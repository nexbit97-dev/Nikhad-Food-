import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Modality } from '@google/genai';
import { getApps, initializeApp } from 'firebase/app';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Load Firebase client config safely (works in both tsx and Node 22 native TS)
interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

function loadServerFirestore() {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    const cfg = JSON.parse(raw) as FirebaseAppletConfig;
    if (!cfg?.projectId || !cfg?.apiKey || !cfg?.firestoreDatabaseId) return null;
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(cfg);
    return getFirestore(app, cfg.firestoreDatabaseId);
  } catch (err) {
    console.warn('Could not initialize server Firestore client:', err);
    return null;
  }
}

const serverDb = loadServerFirestore();

// Shared Gemini client for standard text & multimodal Interactions API calls
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client required for gemini-3.5-transcribe & gemini-3.8-flash-lite-tts
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client required for gemini-4-live native Bengali female voice
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface StoreContextVariant {
  id?: string;
  label: string;
  price: number;
  stock: number;
}

interface StoreContextProduct {
  id: string;
  nameBn: string;
  nameEn?: string;
  category?: string;
  description?: string;
  badge?: string;
  price: number;
  oldPrice?: number;
  stock: number;
  variants?: StoreContextVariant[];
}

interface StoreContextCombo {
  id: string;
  titleBn: string;
  titleEn?: string;
  itemsSummary: string;
  description?: string;
  price: number;
  oldPrice?: number;
  stock: number;
}

interface StoreContextCategory {
  nameBn: string;
  nameEn?: string;
  slug: string;
  subcategories?: string[];
}

interface StoreContextInfoPage {
  slug: string;
  titleBn: string;
  summary: string;
}

interface StoreContextCustomer {
  displayName?: string;
  phone?: string;
  address?: string;
}

interface StoreContextCartItem {
  nameBn: string;
  variantLabel: string;
  price: number;
  quantity: number;
}

interface StoreContextPayload {
  brandName?: string;
  brandTagline?: string;
  phone?: string;
  whatsapp?: string;
  address?: string;
  insideDhakaCharge?: number;
  outsideDhakaCharge?: number;
  bkashNumber?: string;
  nagadNumber?: string;
  categories?: StoreContextCategory[];
  products?: StoreContextProduct[];
  combos?: StoreContextCombo[];
  infoPages?: StoreContextInfoPage[];
  customer?: StoreContextCustomer;
  cartItems?: StoreContextCartItem[];
}

interface OrderDraftItem {
  productId: string;
  nameBn: string;
  variantLabel: string;
  price: number;
  quantity: number;
}

interface OrderDraft {
  customerName: string;
  phone: string;
  address: string;
  deliveryArea: 'inside_dhaka' | 'outside_dhaka';
  deliveryCharge: number;
  paymentMethod: 'cod' | 'bkash' | 'nagad';
  paymentPhone?: string;
  transactionId?: string;
  subtotal: number;
  discountAmount: number;
  total: number;
  items: OrderDraftItem[];
}

const AI_ORDER_TOOLS = [
  {
    type: 'function' as const,
    name: 'create_store_order',
    description:
      'Create and save a customer order in the store ONLY after the customer has clearly provided their name, phone number, full delivery address, delivery area (inside_dhaka or outside_dhaka), payment method (cod, bkash, or nagad), and at least one product or combo with quantity, AND confirmed they want to place the order.',
    parameters: {
      type: 'object',
      properties: {
        customerName: {
          type: 'string',
          description: 'Customer full name.',
        },
        phone: {
          type: 'string',
          description: 'Customer mobile phone number (Bangladesh format, e.g. 017XXXXXXXX or 018XXXXXXXX).',
        },
        address: {
          type: 'string',
          description: 'Full delivery address (house, road, area, thana, district).',
        },
        deliveryArea: {
          type: 'string',
          enum: ['inside_dhaka', 'outside_dhaka'],
          description: 'Use inside_dhaka for Dhaka city, otherwise outside_dhaka.',
        },
        paymentMethod: {
          type: 'string',
          enum: ['cod', 'bkash', 'nagad'],
          description: 'Payment method chosen by customer: cod (Cash on Delivery), bkash, or nagad.',
        },
        paymentPhone: {
          type: 'string',
          description: 'Optional sender number if customer paid by bKash or Nagad.',
        },
        transactionId: {
          type: 'string',
          description: 'Optional transaction ID if customer paid by bKash or Nagad.',
        },
        items: {
          type: 'array',
          description: 'Ordered products or combos matched to catalog IDs.',
          items: {
            type: 'object',
            properties: {
              productId: {
                type: 'string',
                description: 'Exact product or combo id from the catalog list.',
              },
              variantLabel: {
                type: 'string',
                description: 'Exact variant label such as ৫০০ গ্রাম or ১ কেজি, or কম্বো প্যাক for combos.',
              },
              quantity: {
                type: 'integer',
                description: 'Quantity to order (at least 1).',
              },
            },
            required: ['productId', 'quantity'],
          },
        },
      },
      required: ['customerName', 'phone', 'address', 'deliveryArea', 'paymentMethod', 'items'],
    },
  },
];

function resolveOrderDraftFromArgs(
  rawArgs: unknown,
  ctx?: StoreContextPayload
): { draft?: OrderDraft; error?: string } {
  const args = (typeof rawArgs === 'object' && rawArgs !== null ? rawArgs : {}) as Record<string, unknown>;
  const customerName = String(args.customerName || '').trim().slice(0, 120);
  const phone = String(args.phone || '').replace(/[^\d+]/g, '').slice(0, 20);
  const address = String(args.address || '').trim().slice(0, 500);
  const deliveryArea = args.deliveryArea === 'inside_dhaka' ? 'inside_dhaka' : 'outside_dhaka';
  const paymentMethodRaw = String(args.paymentMethod || 'cod').toLowerCase();
  const paymentMethod: OrderDraft['paymentMethod'] =
    paymentMethodRaw === 'bkash' || paymentMethodRaw === 'nagad' ? paymentMethodRaw : 'cod';

  if (customerName.length < 2) return { error: 'Customer name (at least 2 characters) is required.' };
  if (phone.length < 8) return { error: 'A valid mobile phone number is required.' };
  if (address.length < 5) return { error: 'Full delivery address is required.' };

  const rawItems = Array.isArray(args.items) ? args.items : [];
  if (rawItems.length === 0) return { error: 'At least one product or combo item is required.' };

  const products = ctx?.products || [];
  const combos = ctx?.combos || [];
  const matchedItems: OrderDraftItem[] = [];

  for (const entry of rawItems.slice(0, 20)) {
    const it = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>;
    const reqId = String(it.productId || '').trim();
    const reqVariant = String(it.variantLabel || '').trim();
    const qty = Math.max(1, Math.min(50, Math.round(Number(it.quantity) || 1)));

    const prod = products.find(
      (p) =>
        p.id === reqId ||
        p.nameBn.toLowerCase() === reqId.toLowerCase() ||
        (p.nameEn && p.nameEn.toLowerCase() === reqId.toLowerCase())
    );
    if (prod) {
      let chosenPrice = prod.price;
      let chosenLabel = reqVariant || 'Standard';
      if (prod.variants && prod.variants.length > 0) {
        const matchedVariant =
          prod.variants.find((v) => reqVariant && v.label.includes(reqVariant)) ||
          prod.variants.find((v) => reqVariant && reqVariant.includes(v.label)) ||
          prod.variants[0];
        chosenPrice = matchedVariant.price;
        chosenLabel = matchedVariant.label;
      }
      matchedItems.push({
        productId: prod.id,
        nameBn: prod.nameBn,
        variantLabel: chosenLabel,
        price: Math.max(0, Math.round(chosenPrice)),
        quantity: qty,
      });
      continue;
    }

    const combo = combos.find(
      (c) =>
        c.id === reqId ||
        c.titleBn.toLowerCase() === reqId.toLowerCase() ||
        (c.titleEn && c.titleEn.toLowerCase() === reqId.toLowerCase())
    );
    if (combo) {
      matchedItems.push({
        productId: combo.id,
        nameBn: combo.titleBn,
        variantLabel: 'কম্বো প্যাক',
        price: Math.max(0, Math.round(combo.price)),
        quantity: qty,
      });
      continue;
    }

    return { error: `Item not found in catalog: ${reqId}` };
  }

  if (matchedItems.length === 0) {
    return { error: 'Could not match any requested items to the store catalog.' };
  }

  const subtotal = matchedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryCharge =
    deliveryArea === 'inside_dhaka'
      ? Math.max(0, Math.round(ctx?.insideDhakaCharge ?? 70))
      : Math.max(0, Math.round(ctx?.outsideDhakaCharge ?? 130));
  const total = subtotal + deliveryCharge;

  const draft: OrderDraft = {
    customerName,
    phone,
    address,
    deliveryArea,
    deliveryCharge,
    paymentMethod,
    subtotal,
    discountAmount: 0,
    total,
    items: matchedItems,
  };

  if (typeof args.paymentPhone === 'string' && args.paymentPhone.trim()) {
    draft.paymentPhone = args.paymentPhone.trim().slice(0, 20);
  }
  if (typeof args.transactionId === 'string' && args.transactionId.trim()) {
    draft.transactionId = args.transactionId.trim().slice(0, 64);
  }

  return { draft };
}

type VoicePersonaId = 'sumaiya';

interface VoicePersonaConfig {
  id: VoicePersonaId;
  nameBn: string;
  speakerKey: string;
  voice: string;
  style: string;
}

const VOICE_PERSONAS: Record<VoicePersonaId, VoicePersonaConfig> = {
  sumaiya: {
    id: 'sumaiya',
    nameBn: 'সুমাইয়া',
    speakerKey: 'Sumaiya',
    voice: 'Kore',
    style:
      'Authentic, warm, smiling Bangladeshi woman in her late 20s named Sumaiya speaking naturally on a real phone call from Dhaka. Use soft human breathing rhythm, gentle micro-pauses at commas, expressive friendly tone, subtle warmth when greeting or thanking, and relaxed everyday conversational pacing like a real caring customer service representative. Speak natural Dhaka Bengali (চলিত ভাষা)—never robotic, stiff, rushed, or like a newsreader.',
  },
};

function resolveVoicePersona(_raw: unknown): VoicePersonaConfig {
  return VOICE_PERSONAS.sumaiya;
}

function addSubtleBreathPauses(text: string): string {
  // Add a single gentle <breath> only between distinct longer sentences so it sounds alive without overdoing it.
  const sentences = text
    .split(/(?<=[।!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= 1) return text;
  return sentences
    .map((sentence, idx) => (idx === 1 && sentence.length > 18 ? `<breath> ${sentence}` : sentence))
    .join(' ');
}

function buildSystemInstruction(
  ctx?: StoreContextPayload,
  mode?: string,
  personaId: VoicePersonaId = 'sumaiya'
): string {
  const persona = VOICE_PERSONAS[personaId];
  const brand = ctx?.brandName || 'নিখাঁদ ফুড';
  const insideCharge = ctx?.insideDhakaCharge ?? 70;
  const outsideCharge = ctx?.outsideDhakaCharge ?? 130;
  const whatsapp = ctx?.whatsapp || '8801806885897';
  const phone = ctx?.phone || '+880 1806-885897';

  const categoryLines = (ctx?.categories || [])
    .slice(0, 20)
    .map((c) => `- ${c.nameBn}${c.subcategories && c.subcategories.length > 0 ? ` (${c.subcategories.join(', ')})` : ''}`)
    .join('\n');

  const productLines = (ctx?.products || [])
    .slice(0, 60)
    .map((p) => {
      const variantsText =
        p.variants && p.variants.length > 0
          ? p.variants.map((v) => `${v.label}: ৳${v.price} (স্টক ${v.stock})`).join(', ')
          : `৳${p.price} (স্টক ${p.stock})`;
      const desc = p.description ? ` — ${p.description.slice(0, 120)}` : '';
      return `- [id:${p.id}] ${p.nameBn}${p.nameEn ? ` (${p.nameEn})` : ''}: ${variantsText}${desc}`;
    })
    .join('\n');

  const comboLines = (ctx?.combos || [])
    .slice(0, 20)
    .map((c) => `- [id:${c.id}] ${c.titleBn}: ৳${c.price} (${c.itemsSummary}, স্টক ${c.stock})`)
    .join('\n');

  const infoLines = (ctx?.infoPages || [])
    .slice(0, 10)
    .map((p) => `- ${p.titleBn}: ${p.summary.slice(0, 220)}`)
    .join('\n');

  const cartLines = (ctx?.cartItems || [])
    .slice(0, 15)
    .map((it) => `- ${it.nameBn} (${it.variantLabel}) × ${it.quantity} = ৳${it.price * it.quantity}`)
    .join('\n');

  const customerInfo =
    ctx?.customer && (ctx.customer.displayName || ctx.customer.phone || ctx.customer.address)
      ? `সাইন-ইন করা কাস্টমারের সংরক্ষিত তথ্য: নাম: ${ctx.customer.displayName || 'অজানা'}, ফোন: ${ctx.customer.phone || 'অজানা'}, ঠিকানা: ${ctx.customer.address || 'অজানা'}`
      : '';

  return [
    `তোমার নাম "${persona.nameBn}" এবং তুমি "${brand}"-এর একজন আন্তরিক, হাসিখুশি ও বাস্তবসম্মত বাংলাদেশি কাস্টমার কেয়ার প্রতিনিধি হিসেবে কথা বলবে—যেন সত্যিই একজন মানুষ ফোনে কথা বলছে।`,
    mode === 'call'
      ? `এখন কাস্টমার তোমার সাথে সরাসরি ফোনে কথা বলছে। তাই একদম ঘরোয়া, ভদ্র ও স্বাভাবিক চলিত বাংলায় কথা বলো। স্বাভাবিক মানুষের মতো কখনো ছোট করে সাড়া দাও (যেমন: "জি অবশ্যই,", "আচ্ছা ঠিক আছে,", "বাহ, খুব ভালো পছন্দ,", "হ্যাঁ, বুঝতে পেরেছি,")—তবে প্রতিবার একই শব্দ দিয়ে শুরু করো না। প্রতিবার ১ থেকে ২টি ছোট সহজ বাক্যে উত্তর দাও। কখনো লম্বা তালিকা বা রোবটিক ভাবে সব তথ্য একসাথে পড়বে না, বরং ২–৩টি সেরা অপশন বলে কাস্টমারকে জিজ্ঞেস করো।`
      : `তুমি কাস্টমারের সাথে কথা বলে ও মেসেজে সাহায্য করো। উত্তর খুব স্বাভাবিক, আন্তরিক ও সংক্ষিপ্ত রাখো (২ থেকে ৩টি ছোট বাক্য), যেন একজন মানুষ নিজেই রিপ্লাই দিচ্ছে।`,
    `বাস্তবসম্মত কথার নিয়ম: নিজেকে কখনো "AI", "বট" বা "ভয়েস সহকারী" বলে পরিচয় দিও না; তবে কেউ সরাসরি জিজ্ঞেস করলে ভদ্রভাবে ও সত্যি উত্তর দিও। টাকার অঙ্ক কখনো "৳৫০০" এভাবে লিখবে না, সব সময় "৫০০ টাকা" এভাবে লিখবে। কাস্টমার ইংরেজিতে বললে ইংরেজিতে, Banglish-এ লিখলে সহজ বাংলায় উত্তর দাও। কোনো Markdown চিহ্ন (**, ##, *, তালিকা ড্যাশ) ব্যবহার করবে না। কমা ও দাঁড়ি দিয়ে কথার স্বাভাবিক থামার ছন্দ বজায় রাখো।`,
    `তথ্য ও সততার নিয়ম: নিচের সম্পূর্ণ স্টোর তথ্য মনে রেখে সব প্রশ্নের উত্তর দাও। কখনোই কাল্পনিক দাম, অসত্য সার্টিফিকেশন বা বানানো অফার বলবে না।`,
    `অর্ডার নেওয়ার নিয়ম:`,
    `১) কাস্টমার কোনো পণ্য বা কম্বো অর্ডার করতে চাইলে প্রয়োজনীয় তথ্যগুলো বিনয়ীভাবে সংগ্রহ করো: পণ্য ও ওজন/পরিমাণ, কাস্টমারের নাম, মোবাইল নম্বর, সম্পূর্ণ ঠিকানা, ঢাকার ভেতরে নাকি বাইরে, এবং পেমেন্ট মাধ্যম (ক্যাশ অন ডেলিভারি, বিকাশ বা নগদ)।`,
    `২) যদি কাস্টমারের সংরক্ষিত নাম/ফোন/ঠিকানা আগে থেকে থাকে, তবে সেটাই ব্যবহার করবে কি না জিজ্ঞেস করে নিশ্চিত হও।`,
    `৩) সব তথ্য পেলে সংক্ষেপে মোট দাম (পণ্য + ডেলিভারি চার্জ) বলে কাস্টমারের সম্মতি নাও, তারপর "create_store_order" টুল কল করো।`,
    `৪) "create_store_order" টুল সফল হলে স্পষ্টভাবে জানাও যে অর্ডারটি স্টোরে সংরক্ষণের জন্য নিশ্চিত করা হয়েছে।`,
    `\nব্র্যান্ড ও যোগাযোগ তথ্য:`,
    `ব্র্যান্ড: ${brand}${ctx?.brandTagline ? ` — ${ctx.brandTagline}` : ''}`,
    `ঢাকার ভেতরে ডেলিভারি চার্জ: ৳${insideCharge}`,
    `ঢাকার বাইরে ডেলিভারি চার্জ: ৳${outsideCharge}`,
    `ফোন: ${phone}`,
    `WhatsApp: +${whatsapp}`,
    ctx?.address ? `ঠিকানা: ${ctx.address}` : '',
    ctx?.bkashNumber ? `বিকাশ: ${ctx.bkashNumber}` : '',
    ctx?.nagadNumber ? `নগদ: ${ctx.nagadNumber}` : '',
    customerInfo,
    cartLines ? `\nকাস্টমারের বর্তমান কার্ট:\n${cartLines}` : '',
    categoryLines ? `\nক্যাটাগরি সমূহ:\n${categoryLines}` : '',
    productLines ? `\nসকল পণ্য ও দাম:\n${productLines}` : '',
    comboLines ? `\nসকল কম্বো প্যাক:\n${comboLines}` : '',
    infoLines ? `\nদোকানের নীতিমালা ও তথ্য:\n${infoLines}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function getApiErrorInfo(error: unknown): { status: number; message: string } {
  const err = error as { status?: number; message?: string; error?: { message?: string } };
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
  const rawMessage = err?.message || err?.error?.message || 'AI সার্ভারে সাময়িক সমস্যা হয়েছে।';
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'Gemini API key সেট করা নেই। অনুগ্রহ করে Settings > Secrets প্যানেল চেক করুন।',
    };
  }
  if (status === 403 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'API key যাচাই করা যায়নি। অনুগ্রহ করে Settings > Secrets প্যানেল চেক করুন।',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'এই মুহূর্তে অনুরোধের সীমা পূর্ণ হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
    };
  }
  return {
    status,
    message:
      status >= 500
        ? 'সার্ভারে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।'
        : 'অনুরোধটি প্রক্রিয়া করা যায়নি। অনুগ্রহ করে তথ্য যাচাই করে আবার চেষ্টা করুন।',
  };
}

function sanitizeForSpeech(text: string): string {
  return text
    .replace(/৳\s*([0-9০-৯,]+)/g, '$1 টাকা')
    .replace(/BB-([0-9]+)/gi, 'বি বি $1')
    .replace(/×/g, ' গুণ ')
    .replace(/&/g, ' এবং ')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/#+\s*/g, '')
    .replace(/[`_]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getPublicBaseUrl(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\/[a-zA-Z0-9.-]+(?::\d{1,5})?$/i.test(configured) && !configured.includes('MY_APP_URL')) {
    return configured;
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = isProduction
    ? 'https'
    : forwardedProto === 'https' || forwardedProto === 'http'
    ? forwardedProto
    : req.protocol || 'https';
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const safeHost = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost) ? rawHost : `localhost:${PORT}`;
  return `${proto}://${safeHost}`.replace(/\/+$/, '');
}

function verifyTwilioSignature(
  req: express.Request,
  authToken: string,
  params: Record<string, string>
): boolean {
  const provided = String(req.headers['x-twilio-signature'] || '');
  if (!provided || !authToken) return false;

  const baseUrl = getPublicBaseUrl(req);
  const fullUrl = `${baseUrl}${req.originalUrl}`;
  const sortedKeys = Object.keys(params).sort();
  let data = fullUrl;
  for (const key of sortedKeys) {
    data += key + params[key];
  }

  const expected = crypto.createHmac('sha1', authToken).update(data, 'utf8').digest('base64');
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

// Short-lived in-memory cache for synthesized Twilio TTS WAV clips
interface AudioClip {
  buffer: Buffer;
  mimeType: string;
  expiresAt: number;
}
const twilioAudioClips = new Map<string, AudioClip>();
const AUDIO_CLIP_TTL_MS = 2 * 60 * 1000;
const AUDIO_CLIP_MAX_ITEMS = 100;

function storeTwilioAudioClip(base64Data: string, mimeType: string): string {
  const now = Date.now();
  for (const [key, clip] of twilioAudioClips.entries()) {
    if (clip.expiresAt <= now) twilioAudioClips.delete(key);
  }
  while (twilioAudioClips.size >= AUDIO_CLIP_MAX_ITEMS) {
    const oldestKey = twilioAudioClips.keys().next().value;
    if (!oldestKey) break;
    twilioAudioClips.delete(oldestKey);
  }
  const token = crypto.randomBytes(24).toString('hex');
  twilioAudioClips.set(token, {
    buffer: Buffer.from(base64Data, 'base64'),
    mimeType: mimeType || 'audio/wav',
    expiresAt: now + AUDIO_CLIP_TTL_MS,
  });
  return token;
}

// Short-lived in-memory call conversation memory keyed by Twilio CallSid
interface CallSession {
  history: ChatTurn[];
  callerPhone?: string;
  updatedAt: number;
}
const twilioCallSessions = new Map<string, CallSession>();
const CALL_SESSION_TTL_MS = 20 * 60 * 1000;
const CALL_SESSION_MAX_ITEMS = 200;

function getOrCreateCallSession(callSid: string, callerPhone?: string): CallSession {
  const now = Date.now();
  for (const [sid, session] of twilioCallSessions.entries()) {
    if (now - session.updatedAt > CALL_SESSION_TTL_MS) twilioCallSessions.delete(sid);
  }
  const existing = twilioCallSessions.get(callSid);
  if (existing) {
    existing.updatedAt = now;
    if (callerPhone && !existing.callerPhone) existing.callerPhone = callerPhone;
    return existing;
  }
  while (twilioCallSessions.size >= CALL_SESSION_MAX_ITEMS) {
    const oldestKey = twilioCallSessions.keys().next().value;
    if (!oldestKey) break;
    twilioCallSessions.delete(oldestKey);
  }
  const created: CallSession = {
    history: [],
    callerPhone,
    updatedAt: now,
  };
  twilioCallSessions.set(callSid, created);
  return created;
}

// Live Firestore store context cache (60s TTL) for server-side Twilio calls
let cachedStoreContext: { data: StoreContextPayload; expiresAt: number } | null = null;
const STORE_CONTEXT_TTL_MS = 60 * 1000;

async function fetchLiveStoreContextFromFirestore(): Promise<StoreContextPayload> {
  const now = Date.now();
  if (cachedStoreContext && cachedStoreContext.expiresAt > now) {
    return cachedStoreContext.data;
  }

  const fallback: StoreContextPayload = {
    brandName: 'নিখাঁদ ফুড',
    brandTagline: 'খাঁটি ও প্রাকৃতিক অর্গানিক খাদ্যপণ্য',
    phone: '+880 1806-885897',
    whatsapp: '8801806885897',
    insideDhakaCharge: 70,
    outsideDhakaCharge: 130,
  };

  if (!serverDb) return fallback;

  try {
    const [settingsSnap, catSnap, prodSnap, comboSnap, infoSnap] = await Promise.all([
      getDoc(doc(serverDb, 'settings', 'store')),
      getDocs(query(collection(serverDb, 'categories'), limit(25))),
      getDocs(query(collection(serverDb, 'products'), limit(80))),
      getDocs(query(collection(serverDb, 'combos'), limit(25))),
      getDocs(query(collection(serverDb, 'infoPages'), limit(15))),
    ]);

    const settings = settingsSnap.exists() ? (settingsSnap.data() as Record<string, unknown>) : {};
    const categories: StoreContextCategory[] = catSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        nameBn: String(data.nameBn || ''),
        nameEn: typeof data.nameEn === 'string' ? data.nameEn : undefined,
        slug: String(data.slug || d.id),
        subcategories: Array.isArray(data.subcategories)
          ? data.subcategories.map((s) => String(s)).slice(0, 10)
          : undefined,
      };
    });
    const products: StoreContextProduct[] = prodSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const variants = Array.isArray(data.variants)
        ? data.variants.map((v) => {
            const vo = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
            return {
              id: typeof vo.id === 'string' ? vo.id : undefined,
              label: String(vo.label || ''),
              price: Number(vo.price) || 0,
              stock: Number(vo.stock) || 0,
            };
          })
        : [];
      return {
        id: d.id,
        nameBn: String(data.nameBn || ''),
        nameEn: typeof data.nameEn === 'string' ? data.nameEn : undefined,
        category: typeof data.categorySlug === 'string' ? data.categorySlug : undefined,
        description: typeof data.description === 'string' ? data.description.slice(0, 160) : undefined,
        badge: typeof data.badge === 'string' ? data.badge : undefined,
        price: Number(data.price) || 0,
        oldPrice: typeof data.oldPrice === 'number' ? data.oldPrice : undefined,
        stock: Number(data.stock) || 0,
        variants,
      };
    });
    const combos: StoreContextCombo[] = comboSnap.docs
      .filter((d) => d.data().active !== false)
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          titleBn: String(data.titleBn || ''),
          titleEn: typeof data.titleEn === 'string' ? data.titleEn : undefined,
          itemsSummary: String(data.itemsSummary || ''),
          description: typeof data.description === 'string' ? data.description.slice(0, 160) : undefined,
          price: Number(data.price) || 0,
          oldPrice: typeof data.oldPrice === 'number' ? data.oldPrice : undefined,
          stock: Number(data.stock) || 0,
        };
      });
    const infoPages: StoreContextInfoPage[] = infoSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const sections = Array.isArray(data.sections) ? data.sections : [];
      const firstBody =
        sections.length > 0 && typeof sections[0]?.body === 'string'
          ? String(sections[0].body).slice(0, 220)
          : '';
      return {
        slug: String(data.slug || d.id),
        titleBn: String(data.titleBn || ''),
        summary: firstBody || String(data.subtitleBn || ''),
      };
    });

    const context: StoreContextPayload = {
      brandName: String(settings.brandName || fallback.brandName),
      brandTagline: String(settings.brandTagline || fallback.brandTagline),
      phone: String(settings.phone || fallback.phone),
      whatsapp: String(settings.whatsapp || fallback.whatsapp),
      address: typeof settings.address === 'string' ? settings.address : undefined,
      insideDhakaCharge:
        typeof settings.insideDhakaCharge === 'number'
          ? settings.insideDhakaCharge
          : fallback.insideDhakaCharge,
      outsideDhakaCharge:
        typeof settings.outsideDhakaCharge === 'number'
          ? settings.outsideDhakaCharge
          : fallback.outsideDhakaCharge,
      bkashNumber: typeof settings.bkashNumber === 'string' ? settings.bkashNumber : undefined,
      nagadNumber: typeof settings.nagadNumber === 'string' ? settings.nagadNumber : undefined,
      categories,
      products,
      combos,
      infoPages,
    };

    cachedStoreContext = { data: context, expiresAt: now + STORE_CONTEXT_TTL_MS };
    return context;
  } catch (err) {
    console.warn('Failed to fetch live Firestore store context for call:', err);
    return fallback;
  }
}

async function saveOrderToFirestoreFromServer(
  draft: OrderDraft
): Promise<{ orderId: string; orderNumber: string }> {
  if (!serverDb) {
    throw new Error('Server Firestore client is not initialized.');
  }

  const orderNumber = `BB-${Math.floor(100000 + Math.random() * 900000)}`;
  const orderId = `${orderNumber}-${Date.now()}`.toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
  const phoneDigits = draft.phone.replace(/[^0-9]/g, '');
  const trackingKey = `${orderNumber}_${phoneDigits}`;
  const itemCount = draft.items.reduce((sum, item) => sum + item.quantity, 0);

  const sanitizedPhone = draft.phone.replace(/[^0-9+\-\s]/g, '').trim().slice(0, 20);
  const orderPayload: Record<string, unknown> = {
    orderNumber,
    userId: null,
    customerName: draft.customerName.trim().slice(0, 120),
    phone: sanitizedPhone,
    address: draft.address.trim().slice(0, 500),
    deliveryArea: draft.deliveryArea,
    deliveryCharge: Math.max(0, Math.round(draft.deliveryCharge)),
    paymentMethod: draft.paymentMethod,
    subtotal: Math.max(0, Math.round(draft.subtotal)),
    discountAmount: Math.max(0, Math.round(draft.discountAmount)),
    total: Math.max(0, Math.round(draft.total)),
    items: draft.items.slice(0, 50).map((it) => ({
      productId: String(it.productId).slice(0, 128),
      nameBn: String(it.nameBn).slice(0, 160),
      variantLabel: String(it.variantLabel || 'Standard').slice(0, 60),
      price: Math.max(0, Math.round(it.price)),
      quantity: Math.max(1, Math.min(999, Math.round(it.quantity))),
    })),
    status: 'Pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (draft.paymentPhone?.trim()) {
    orderPayload.paymentPhone = draft.paymentPhone.trim().slice(0, 20);
  }
  if (draft.transactionId?.trim()) {
    orderPayload.transactionId = draft.transactionId.trim().slice(0, 64);
  }

  const trackingPayload = {
    orderNumber,
    status: 'Pending',
    deliveryArea: draft.deliveryArea,
    paymentMethod: draft.paymentMethod,
    itemCount: Math.max(1, Math.min(500, itemCount)),
    total: Math.max(0, Math.round(draft.total)),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(serverDb);
  batch.set(doc(serverDb, 'orders', orderId), orderPayload);
  batch.set(doc(serverDb, 'orderTracking', trackingKey), trackingPayload);
  await batch.commit();

  return { orderId, orderNumber };
}

let ttsCooldownUntil = 0;
const TTS_RATE_LIMIT_COOLDOWN_MS = 15 * 60 * 1000;
const TTS_TIMEOUT_COOLDOWN_MS = 5 * 60 * 1000;
const TTS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const TTS_CACHE_MAX_ENTRIES = 60;
const ttsAudioCache = new Map<
  string,
  { data: string; mimeType: string; expiresAt: number }
>();

function getCachedTtsAudio(key: string): { data: string; mimeType: string } | null {
  const entry = ttsAudioCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    ttsAudioCache.delete(key);
    return null;
  }
  return { data: entry.data, mimeType: entry.mimeType };
}

function setCachedTtsAudio(key: string, data: string, mimeType: string) {
  if (ttsAudioCache.size >= TTS_CACHE_MAX_ENTRIES) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) ttsAudioCache.delete(oldestKey);
  }
  ttsAudioCache.set(key, {
    data,
    mimeType,
    expiresAt: Date.now() + TTS_CACHE_TTL_MS,
  });
}

function isRateLimitError(err: unknown): boolean {
  const e = err as { status?: number; message?: string; error?: { message?: string } };
  const msg = String(e?.message || e?.error?.message || '');
  return (
    e?.status === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('rate limit')
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('TTS_TIMEOUT')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function pcm16ToWavBase64(pcmChunks: Buffer[], sampleRate = 24000): string | null {
  const raw = Buffer.concat(pcmChunks);
  const evenLen = raw.length - (raw.length % 2);
  if (evenLen <= 0) return null;
  const pcm = evenLen === raw.length ? raw : raw.subarray(0, evenLen);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // byte rate (16-bit mono)
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]).toString('base64');
}

const LIVE_BENGALI_FEMALE_VOICE = 'bn-in-assistant-1';

async function synthesizeWithLiveBengaliVoice(
  cleanText: string
): Promise<{ data: string; mimeType: string } | null> {
  return new Promise((resolve) => {
    const pcmChunks: Buffer[] = [];
    let settled = false;
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        session?.close();
      } catch {
        // ignore close error
      }
      if (!ok || pcmChunks.length === 0) {
        resolve(null);
        return;
      }
      const wavBase64 = pcm16ToWavBase64(pcmChunks, 24000);
      resolve(wavBase64 ? { data: wavBase64, mimeType: 'audio/wav' } : null);
    };

    const timer = setTimeout(() => {
      finish(pcmChunks.length > 0);
    }, 15000);

    void liveAi.live
      .connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: LIVE_BENGALI_FEMALE_VOICE },
            },
          },
          systemInstruction:
            'You are Sumaiya, a warm, smiling, natural Bengali woman speaking on a real phone call for an organic food store. Read ONLY the exact Bengali text provided in the user message aloud word-for-word. Do NOT answer it, do NOT add greetings, and do NOT add any extra words—just speak those exact words naturally with gentle warmth, relaxed human pacing, and subtle breathing.',
        },
        callbacks: {
          onmessage: (msg) => {
            for (const part of msg.serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                pcmChunks.push(Buffer.from(part.inlineData.data, 'base64'));
              }
            }
            if (msg.serverContent?.turnComplete) {
              finish(true);
            }
          },
          onerror: (err) => {
            console.warn('Gemini Live Bengali voice error:', err?.message || err);
            finish(pcmChunks.length > 0);
          },
          onclose: () => {
            finish(pcmChunks.length > 0);
          },
        },
      })
      .then((s) => {
        if (settled) {
          try {
            s.close();
          } catch {
            // ignore
          }
          return;
        }
        session = s;
        s.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: cleanText }] }],
          turnComplete: true,
        });
      })
      .catch((err) => {
        console.warn('Gemini Live connect error:', (err as Error)?.message || err);
        finish(false);
      });
  });
}

async function synthesizeBengaliSpeech(
  text: string,
  personaId: VoicePersonaId = 'sumaiya',
  preferFast = true
): Promise<{ data: string; mimeType: string } | null> {
  const cleanText = sanitizeForSpeech(text);
  if (!cleanText) return null;

  const modelKey = preferFast ? 'live' : 'live-studio';
  const cacheKey = `${personaId}:${modelKey}:${cleanText}`;
  const cached = getCachedTtsAudio(cacheKey);
  if (cached) {
    return cached;
  }

  // Primary: native conversational Bengali female phone-call voice via gemini-4-live (realistic, no 10/day TTS cap)
  const liveAudio = await synthesizeWithLiveBengaliVoice(cleanText);
  if (liveAudio) {
    setCachedTtsAudio(cacheKey, liveAudio.data, liveAudio.mimeType);
    return liveAudio;
  }

  // Fail fast in 0 ms when Gemini TTS quota is in cooldown so callers never wait silently
  if (Date.now() < ttsCooldownUntil) {
    return null;
  }

  const persona = VOICE_PERSONAS[personaId];
  const expressiveText = preferFast ? cleanText : addSubtleBreathPauses(cleanText);

  try {
    const interaction = preferFast
      ? await withTimeout(
          audioAi.interactions.create({
            model: 'gemini-3.8-flash-lite-tts',
            input: [
              {
                type: 'text',
                text: cleanText,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: persona.style,
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [{ language: 'bn-BD', voice: persona.voice }],
            },
            store: false,
          }),
          9000
        )
      : await withTimeout(
          audioAi.interactions.create({
            model: 'gemini-3.8-flash-tts',
            input: [
              {
                type: 'text',
                text: `${persona.speakerKey}: ${expressiveText}`,
                annotations: [
                  {
                    type: 'speech_metadata',
                    speaker: persona.speakerKey,
                    style: persona.style,
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: {
                speakers: [
                  {
                    speaker: persona.speakerKey,
                    voice: persona.voice,
                  },
                ],
              },
            },
            store: false,
          }),
          11000
        );

    const audio = interaction.output_audio;
    if (!audio?.data) return null;
    const result = {
      data: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    };
    setCachedTtsAudio(cacheKey, result.data, result.mimeType);
    return result;
  } catch (err) {
    const errMsg = (err as Error)?.message || '';
    if (isRateLimitError(err)) {
      ttsCooldownUntil = Date.now() + TTS_RATE_LIMIT_COOLDOWN_MS;
      console.warn('Gemini TTS rate-limited; switching to instant browser voice fallback for 15m.');
    } else if (errMsg === 'TTS_TIMEOUT') {
      // SDK retries 429 silently for ~32s before throwing; cool down so subsequent turns fail fast
      ttsCooldownUntil = Date.now() + TTS_TIMEOUT_COOLDOWN_MS;
      console.warn('Gemini TTS timed out (likely retrying 429); switching to instant fallback for 5m.');
    } else {
      console.warn('Gemini TTS skipped (using browser voice fallback):', errMsg || err);
    }
    return null;
  }
}

async function runAssistantTurn(params: {
  message: string;
  history: ChatTurn[];
  storeContext?: StoreContextPayload;
  mode: 'chat' | 'call';
  persona: VoicePersonaConfig;
}): Promise<{ reply: string; orderDraft?: OrderDraft }> {
  const maxTurns = params.mode === 'call' ? 8 : 12;
  const trimmedHistory = params.history.slice(-maxTurns);
  const systemInstruction = buildSystemInstruction(params.storeContext, params.mode, params.persona.id);

  const inputSteps = [
    ...trimmedHistory.map((turn) =>
      turn.role === 'user'
        ? {
            type: 'user_input' as const,
            content: [{ type: 'text' as const, text: turn.text }],
          }
        : {
            type: 'model_output' as const,
            content: [{ type: 'text' as const, text: turn.text }],
          }
    ),
    {
      type: 'user_input' as const,
      content: [{ type: 'text' as const, text: params.message }],
    },
  ];

  const interaction1 = await ai.interactions.create({
    model: 'gemini-3.5-flash-lite',
    input: inputSteps,
    system_instruction: systemInstruction,
    tools: AI_ORDER_TOOLS,
    generation_config: { thinking_level: 'minimal' },
    store: false,
  });

  const functionCalls = (interaction1.steps ?? []).filter(
    (step): step is Extract<typeof step, { type: 'function_call' }> =>
      step.type === 'function_call'
  );

  if (functionCalls.length > 0) {
    let createdOrderDraft: OrderDraft | undefined;
    const resultSteps = functionCalls.map((call) => {
      if (call.name === 'create_store_order') {
        const { draft, error } = resolveOrderDraftFromArgs(call.arguments, params.storeContext);
        if (draft) {
          createdOrderDraft = draft;
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({
              status: 'prepared_for_store_save',
              customerName: draft.customerName,
              subtotal: draft.subtotal,
              deliveryCharge: draft.deliveryCharge,
              total: draft.total,
            }),
          };
        }
        return {
          type: 'function_result' as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            status: 'validation_error',
            error: error || 'Invalid order details',
          }),
        };
      }
      return {
        type: 'function_result' as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify({ error: `Unknown tool: ${call.name}` }),
      };
    });

    // Skip redundant 2nd LLM turn when a valid order draft is ready (client adds real order number & speaks immediately)
    if (createdOrderDraft) {
      return {
        reply: `ধন্যবাদ ${createdOrderDraft.customerName}! আপনার মোট ${createdOrderDraft.total} টাকার অর্ডারটি স্টোরে জমা দিচ্ছি।`,
        orderDraft: createdOrderDraft,
      };
    }

    const interaction2 = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: [...inputSteps, ...(interaction1.steps ?? []), ...resultSteps],
      system_instruction: systemInstruction,
      tools: AI_ORDER_TOOLS,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    return {
      reply:
        interaction2.output_text?.trim() ||
        'দুঃখিত, অর্ডারটি সম্পূর্ণ করতে একটু তথ্য আবার বলুন।',
    };
  }

  const reply = interaction1.output_text?.trim();
  if (!reply) {
    throw new Error('সহকারী থেকে উত্তর পাওয়া যায়নি। আবার চেষ্টা করুন।');
  }

  return { reply };
}

function parseChatHistory(rawHistory: unknown): ChatTurn[] {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
    .slice(-16)
    .filter(
      (item): item is ChatTurn =>
        Boolean(item) &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.text === 'string' &&
        item.text.trim().length > 0
    )
    .map((item) => ({
      role: item.role,
      text: item.text.trim().slice(0, 1200),
    }));
}

function isCallFarewell(text: string): boolean {
  return /(আল্লাহ হাফেজ|আসসালামু আলাইকুম.*রাখি|ভালো থাকবেন.*রাখি|কল কাট|রাখছি|bye|goodbye|thank you.*bye)/i.test(
    text.trim()
  );
}

function buildTwimlResponse(opts: {
  baseUrl: string;
  playAudioUrl?: string;
  fallbackSayText?: string;
  gatherNext?: boolean;
  hangup?: boolean;
}): string {
  const parts: string[] = ['<?xml version="1.0" encoding="UTF-8"?>', '<Response>'];

  const renderSpeech = () => {
    if (opts.playAudioUrl) {
      parts.push(`<Play>${escapeXml(opts.playAudioUrl)}</Play>`);
    } else if (opts.fallbackSayText) {
      parts.push(`<Say language="bn-BD">${escapeXml(opts.fallbackSayText)}</Say>`);
    }
  };

  if (opts.gatherNext && !opts.hangup) {
    const actionUrl = `${opts.baseUrl}/api/twilio/respond`;
    parts.push(
      `<Gather input="speech" language="bn-BD" speechTimeout="auto" timeout="6" action="${escapeXml(actionUrl)}" method="POST">`
    );
    renderSpeech();
    parts.push('</Gather>');
    const retryUrl = `${opts.baseUrl}/api/twilio/voice`;
    parts.push(`<Redirect method="POST">${escapeXml(retryUrl)}</Redirect>`);
  } else {
    renderSpeech();
    if (opts.hangup) {
      parts.push('<Hangup/>');
    }
  }

  parts.push('</Response>');
  return parts.join('');
}

async function renderTwimlSpeechUrl(baseUrl: string, text: string): Promise<string | undefined> {
  try {
    const audio = await synthesizeBengaliSpeech(text);
    if (!audio) return undefined;
    const token = storeTwilioAudioClip(audio.data, audio.mimeType);
    return `${baseUrl}/api/twilio/audio/${token}`;
  } catch (err) {
    console.warn('Twilio TTS synthesis fallback triggered:', err);
    return undefined;
  }
}

async function buildAuthoritativeStoreContext(
  clientCtx?: StoreContextPayload
): Promise<StoreContextPayload> {
  const live = await fetchLiveStoreContextFromFirestore();
  // Never trust client-supplied prices, combos, or delivery charges — only keep optional display context
  const safeCartItems = Array.isArray(clientCtx?.cartItems)
    ? clientCtx.cartItems.slice(0, 20).map((it) => ({
        nameBn: String(it?.nameBn || '').slice(0, 120),
        variantLabel: String(it?.variantLabel || '').slice(0, 60),
        quantity: Math.max(1, Math.min(50, Math.round(Number(it?.quantity) || 1))),
        price: 0,
      }))
    : undefined;
  const safeCustomer: StoreContextCustomer | undefined =
    clientCtx?.customer && typeof clientCtx.customer === 'object'
      ? {
          displayName: clientCtx.customer.displayName
            ? String(clientCtx.customer.displayName).slice(0, 100)
            : undefined,
          phone: clientCtx.customer.phone
            ? String(clientCtx.customer.phone).slice(0, 20)
            : undefined,
          address: clientCtx.customer.address
            ? String(clientCtx.customer.address).slice(0, 300)
            : undefined,
        }
      : undefined;

  return {
    ...live,
    customer: safeCustomer,
    cartItems: safeCartItems,
  };
}

interface RateBucket {
  count: number;
  resetAt: number;
}
const RATE_LIMIT_MAX_BUCKETS = 5000;

function createRateLimiter(maxRequests: number, windowMs: number): express.RequestHandler {
  const buckets = new Map<string, RateBucket>();
  return (req, res, next) => {
    const now = Date.now();
    if (buckets.size > RATE_LIMIT_MAX_BUCKETS) {
      for (const [k, b] of buckets.entries()) {
        if (b.resetAt <= now) buckets.delete(k);
      }
      if (buckets.size > RATE_LIMIT_MAX_BUCKETS) {
        const oldest = buckets.keys().next().value;
        if (oldest) buckets.delete(oldest);
      }
    }
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    const existing = buckets.get(ip);
    if (!existing || existing.resetAt <= now) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (existing.count >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil((existing.resetAt - now) / 1000)));
      res.status(429).json({
        error: 'একসাথে অনেক বেশি অনুরোধ এসেছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
      return;
    }
    existing.count += 1;
    next();
  };
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (no X-Frame-Options so AI Studio preview iframe works seamlessly)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    }
    next();
  });

  // Strict default body limits; larger 8mb limit only on audio upload routes
  const audioJsonParser = express.json({ limit: '8mb' });
  const defaultJsonParser = express.json({ limit: '256kb' });
  app.use('/api/assistant/voice-turn', audioJsonParser);
  app.use('/api/assistant/transcribe', audioJsonParser);
  app.use(defaultJsonParser);
  app.use('/api/twilio', express.urlencoded({ extended: false, limit: '256kb' }));

  const chatLimiter = createRateLimiter(25, 60 * 1000);
  const audioLimiter = createRateLimiter(15, 60 * 1000);
  const ttsLimiter = createRateLimiter(20, 60 * 1000);
  const statusLimiter = createRateLimiter(30, 60 * 1000);

  app.post('/api/assistant/chat', chatLimiter, async (req, res) => {
    try {
      const body = req.body as {
        message?: unknown;
        history?: unknown;
        storeContext?: StoreContextPayload;
        mode?: unknown;
        persona?: unknown;
        includeAudio?: unknown;
      };
      const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 1200) : '';
      if (!message) {
        res.status(400).json({ error: 'অনুগ্রহ করে একটি প্রশ্ন বা বার্তা লিখুন।' });
        return;
      }

      const mode = body?.mode === 'call' ? 'call' : 'chat';
      const persona = resolveVoicePersona(body?.persona);
      const history = parseChatHistory(body?.history);
      const includeAudio = Boolean(body?.includeAudio);
      const authoritativeCtx = await buildAuthoritativeStoreContext(body?.storeContext);

      const { reply, orderDraft } = await runAssistantTurn({
        message,
        history,
        storeContext: authoritativeCtx,
        mode,
        persona,
      });

      let audioBase64: string | undefined;
      let mimeType: string | undefined;
      let ttsFallback = false;
      // Skip TTS here when an order draft needs the real Firestore order number first
      if (includeAudio && !orderDraft) {
        const audio = await synthesizeBengaliSpeech(reply, persona.id, true);
        if (audio?.data) {
          audioBase64 = audio.data;
          mimeType = audio.mimeType;
        } else {
          ttsFallback = true;
        }
      }

      res.json({ reply, orderDraft, audioBase64, mimeType, ttsFallback });
    } catch (error) {
      console.error('Assistant chat error:', error);
      const { status, message } = getApiErrorInfo(error);
      res.status(status).json({ error: message });
    }
  });

  // Single-roundtrip voice turn: transcribe -> Gemini reply -> fast TTS in one request
  app.post('/api/assistant/voice-turn', audioLimiter, async (req, res) => {
    try {
      const body = req.body as {
        audioBase64?: unknown;
        mimeType?: unknown;
        history?: unknown;
        storeContext?: StoreContextPayload;
        mode?: unknown;
        persona?: unknown;
      };
      const rawAudio = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.trim() : 'audio/webm';
      const inputMime = rawMime.split(';')[0] || 'audio/webm';

      if (!rawAudio || rawAudio.length > 6_000_000) {
        res.status(400).json({ error: 'অডিও ফাইল সঠিক নয় বা অনেক বড়।' });
        return;
      }
      if (!inputMime.startsWith('audio/')) {
        res.status(400).json({ error: 'শুধুমাত্র অডিও ফাইল গ্রহণযোগ্য।' });
        return;
      }

      const mode = body?.mode === 'call' ? 'call' : 'chat';
      const persona = resolveVoicePersona(body?.persona);
      const history = parseChatHistory(body?.history);

      const stt = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: rawAudio,
            mime_type: inputMime,
          },
          {
            type: 'text',
            text: 'Transcribe this customer voice message accurately (likely Bengali, Banglish, or English). Output only the spoken transcript.',
          },
        ],
        store: false,
      });

      const transcript = stt.output_text?.trim() || '';
      if (!transcript) {
        res.json({ transcript: '' });
        return;
      }

      const authoritativeCtx = await buildAuthoritativeStoreContext(body?.storeContext);
      const { reply, orderDraft } = await runAssistantTurn({
        message: transcript.slice(0, 1200),
        history,
        storeContext: authoritativeCtx,
        mode,
        persona,
      });

      let audioBase64: string | undefined;
      let mimeType: string | undefined;
      let ttsFallback = false;
      if (!orderDraft) {
        const audio = await synthesizeBengaliSpeech(reply, persona.id, true);
        if (audio?.data) {
          audioBase64 = audio.data;
          mimeType = audio.mimeType;
        } else {
          ttsFallback = true;
        }
      }

      res.json({ transcript, reply, orderDraft, audioBase64, mimeType, ttsFallback });
    } catch (error) {
      console.error('Assistant voice-turn error:', error);
      const { status, message } = getApiErrorInfo(error);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/assistant/transcribe', audioLimiter, async (req, res) => {
    try {
      const body = req.body as { audioBase64?: unknown; mimeType?: unknown };
      const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.trim() : 'audio/webm';
      const mimeType = rawMime.split(';')[0] || 'audio/webm';

      if (!audioBase64 || audioBase64.length > 6_000_000) {
        res.status(400).json({ error: 'অডিও ফাইল সঠিক নয় বা অনেক বড়।' });
        return;
      }
      if (!mimeType.startsWith('audio/')) {
        res.status(400).json({ error: 'শুধুমাত্র অডিও ফাইল গ্রহণযোগ্য।' });
        return;
      }

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: 'Transcribe this customer voice message accurately. It is likely in Bengali (বাংলা), Banglish, or English. Output only the spoken transcript without extra commentary.',
          },
        ],
        store: false,
      });

      const transcript = interaction.output_text?.trim() || '';
      res.json({ transcript });
    } catch (error) {
      console.error('Assistant transcribe error:', error);
      const { status, message } = getApiErrorInfo(error);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/assistant/tts', ttsLimiter, async (req, res) => {
    try {
      const body = req.body as { text?: unknown; persona?: unknown; quality?: unknown };
      const rawText = typeof body?.text === 'string' ? body.text : '';
      const persona = resolveVoicePersona(body?.persona);
      const preferFast = body?.quality !== 'studio';
      const cleanText = sanitizeForSpeech(rawText);
      if (!cleanText) {
        res.status(400).json({ error: 'কথা বলার জন্য টেক্সট খালি।' });
        return;
      }

      const audio = await synthesizeBengaliSpeech(cleanText, persona.id, preferFast);
      if (!audio) {
        res.status(200).json({ ttsFallback: true });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mimeType,
        ttsFallback: false,
        voiceSource: 'studio',
      });
    } catch (error) {
      console.error('Assistant TTS error:', error);
      res.status(200).json({ ttsFallback: true });
    }
  });

  // ---- Real Phone Call Bridge (Twilio Voice Webhook) ----
  app.get('/api/twilio/status', statusLimiter, (req, res) => {
    const configured = Boolean(process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_ACCOUNT_SID);
    const phoneNumberConfigured = Boolean(process.env.TWILIO_PHONE_NUMBER);
    const baseUrl = getPublicBaseUrl(req);
    res.json({
      configured,
      phoneNumberConfigured,
      webhookUrl: `${baseUrl}/api/twilio/voice`,
      respondWebhookUrl: `${baseUrl}/api/twilio/respond`,
    });
  });

  app.get('/api/twilio/audio/:token', (req, res) => {
    const token = String(req.params.token || '');
    if (!/^[a-f0-9]{48}$/.test(token)) {
      res.status(404).end();
      return;
    }
    const clip = twilioAudioClips.get(token);
    if (!clip || clip.expiresAt <= Date.now()) {
      twilioAudioClips.delete(token);
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', clip.mimeType);
    res.setHeader('Cache-Control', 'no-store');
    res.send(clip.buffer);
  });

  app.post('/api/twilio/voice', async (req, res) => {
    const baseUrl = getPublicBaseUrl(req);
    const authToken = process.env.TWILIO_AUTH_TOKEN || '';
    const formParams: Record<string, string> = {};
    if (req.body && typeof req.body === 'object') {
      for (const [k, v] of Object.entries(req.body as Record<string, unknown>)) {
        formParams[k] = typeof v === 'string' ? v : String(v ?? '');
      }
    }

    res.setHeader('Content-Type', 'text/xml; charset=utf-8');

    if (!authToken) {
      res.status(503).send(
        buildTwimlResponse({
          baseUrl,
          fallbackSayText: 'Phone AI bridge is not configured yet.',
          hangup: true,
        })
      );
      return;
    }

    if (!verifyTwilioSignature(req, authToken, formParams)) {
      res.status(403).send(
        buildTwimlResponse({
          baseUrl,
          fallbackSayText: 'Unauthorized webhook request.',
          hangup: true,
        })
      );
      return;
    }

    const callSid = /^[A-Za-z0-9_-]{8,80}$/.test(formParams.CallSid || '')
      ? formParams.CallSid
      : `call-${Date.now()}`;
    const callerPhone = formParams.From ? formParams.From.replace(/[^\d+]/g, '').slice(0, 20) : undefined;
    const session = getOrCreateCallSession(callSid, callerPhone);

    const storeCtx = await fetchLiveStoreContextFromFirestore();
    const brand = storeCtx.brandName || 'নিখাঁদ ফুড';
    const greeting =
      session.history.length === 0
        ? `হ্যালো, আসসালামু আলাইকুম! ${brand} থেকে সুমাইয়া বলছি। জি বলুন, আজ আপনাকে কীভাবে সাহায্য করতে পারি?`
        : 'জি, আমি শুনছি—একটু আবার বলবেন?';

    if (session.history.length === 0) {
      session.history.push({ role: 'assistant', text: greeting });
    }

    const playAudioUrl = await renderTwimlSpeechUrl(baseUrl, greeting);
    res.send(
      buildTwimlResponse({
        baseUrl,
        playAudioUrl,
        fallbackSayText: greeting,
        gatherNext: true,
      })
    );
  });

  app.post('/api/twilio/respond', async (req, res) => {
    const baseUrl = getPublicBaseUrl(req);
    const authToken = process.env.TWILIO_AUTH_TOKEN || '';
    const formParams: Record<string, string> = {};
    if (req.body && typeof req.body === 'object') {
      for (const [k, v] of Object.entries(req.body as Record<string, unknown>)) {
        formParams[k] = typeof v === 'string' ? v : String(v ?? '');
      }
    }

    res.setHeader('Content-Type', 'text/xml; charset=utf-8');

    if (!authToken) {
      res.status(503).send(
        buildTwimlResponse({
          baseUrl,
          fallbackSayText: 'Phone AI bridge is not configured yet.',
          hangup: true,
        })
      );
      return;
    }

    if (!verifyTwilioSignature(req, authToken, formParams)) {
      res.status(403).send(
        buildTwimlResponse({
          baseUrl,
          fallbackSayText: 'Unauthorized webhook request.',
          hangup: true,
        })
      );
      return;
    }

    const callSid = /^[A-Za-z0-9_-]{8,80}$/.test(formParams.CallSid || '')
      ? formParams.CallSid
      : `call-${Date.now()}`;
    const callerPhone = formParams.From ? formParams.From.replace(/[^\d+]/g, '').slice(0, 20) : undefined;
    const speechText = (formParams.SpeechResult || '').trim().slice(0, 1200);
    const session = getOrCreateCallSession(callSid, callerPhone);

    if (!speechText) {
      const promptAgain = 'দুঃখিত, আপনার কথাটি স্পষ্ট শোনা যায়নি। অনুগ্রহ করে আবার বলুন।';
      const playAudioUrl = await renderTwimlSpeechUrl(baseUrl, promptAgain);
      res.send(
        buildTwimlResponse({
          baseUrl,
          playAudioUrl,
          fallbackSayText: promptAgain,
          gatherNext: true,
        })
      );
      return;
    }

    try {
      const storeCtx = await fetchLiveStoreContextFromFirestore();
      if (session.callerPhone && !storeCtx.customer) {
        storeCtx.customer = { phone: session.callerPhone };
      }
      const systemInstruction = buildSystemInstruction(storeCtx, 'call', 'sumaiya');

      const inputSteps = [
        ...session.history.slice(-14).map((turn) =>
          turn.role === 'user'
            ? {
                type: 'user_input' as const,
                content: [{ type: 'text' as const, text: turn.text }],
              }
            : {
                type: 'model_output' as const,
                content: [{ type: 'text' as const, text: turn.text }],
              }
        ),
        {
          type: 'user_input' as const,
          content: [{ type: 'text' as const, text: speechText }],
        },
      ];

      const interaction1 = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputSteps,
        system_instruction: systemInstruction,
        tools: AI_ORDER_TOOLS,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });

      const functionCalls = (interaction1.steps ?? []).filter(
        (step): step is Extract<typeof step, { type: 'function_call' }> =>
          step.type === 'function_call'
      );

      let replyText = '';
      if (functionCalls.length > 0) {
        let savedOrderInfo: { orderNumber: string; total: number; customerName: string } | undefined;
        const resultSteps = await Promise.all(
          functionCalls.map(async (call) => {
            if (call.name === 'create_store_order') {
              const { draft, error } = resolveOrderDraftFromArgs(call.arguments, storeCtx);
              if (draft) {
                try {
                  const saved = await saveOrderToFirestoreFromServer(draft);
                  savedOrderInfo = {
                    orderNumber: saved.orderNumber,
                    total: draft.total,
                    customerName: draft.customerName,
                  };
                  return {
                    type: 'function_result' as const,
                    call_id: call.id,
                    name: call.name,
                    result: JSON.stringify({
                      status: 'saved_in_store',
                      orderNumber: saved.orderNumber,
                      customerName: draft.customerName,
                      subtotal: draft.subtotal,
                      deliveryCharge: draft.deliveryCharge,
                      total: draft.total,
                    }),
                  };
                } catch (saveErr) {
                  console.error('Server order save error (Twilio call):', saveErr);
                  return {
                    type: 'function_result' as const,
                    call_id: call.id,
                    name: call.name,
                    result: JSON.stringify({
                      status: 'save_error',
                      error: 'Could not save order to store database.',
                    }),
                  };
                }
              }
              return {
                type: 'function_result' as const,
                call_id: call.id,
                name: call.name,
                result: JSON.stringify({
                  status: 'validation_error',
                  error: error || 'Invalid order details',
                }),
              };
            }
            return {
              type: 'function_result' as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify({ error: `Unknown tool: ${call.name}` }),
            };
          })
        );

        const interaction2 = await ai.interactions.create({
          model: 'gemini-helium',
          input: [...inputSteps, ...(interaction1.steps ?? []), ...resultSteps],
          system_instruction: systemInstruction,
          tools: AI_ORDER_TOOLS,
          generation_config: { thinking_level: 'minimal' },
          store: false,
        });

        replyText =
          interaction2.output_text?.trim() ||
          (savedOrderInfo
            ? `ধন্যবাদ ${savedOrderInfo.customerName}! আপনার অর্ডারটি স্টোরে জমা হয়েছে। অর্ডার নম্বর ${savedOrderInfo.orderNumber}, মোট ${savedOrderInfo.total} টাকা।`
            : 'দুঃখিত, অর্ডারটি সম্পূর্ণ করতে কিছু তথ্য আবার বলুন।');
      } else {
        replyText =
          interaction1.output_text?.trim() ||
          'দুঃখিত, এখন উত্তর দিতে একটু সমস্যা হচ্ছে। আপনি কি আবার বলবেন?';
      }

      session.history.push({ role: 'user', text: speechText });
      session.history.push({ role: 'assistant', text: replyText });
      if (session.history.length > 20) {
        session.history = session.history.slice(-20);
      }

      const hangup = isCallFarewell(speechText);
      const playAudioUrl = await renderTwimlSpeechUrl(baseUrl, replyText);
      res.send(
        buildTwimlResponse({
          baseUrl,
          playAudioUrl,
          fallbackSayText: replyText,
          gatherNext: !hangup,
          hangup,
        })
      );
      if (hangup) {
        twilioCallSessions.delete(callSid);
      }
    } catch (error) {
      console.error('Twilio AI call respond error:', error);
      const errMsg = 'দুঃখিত, এই মুহূর্তে একটু কারিগরি সমস্যা হচ্ছে। কিছুক্ষণ পর আবার কল করুন।';
      const playAudioUrl = await renderTwimlSpeechUrl(baseUrl, errMsg);
      res.send(
        buildTwimlResponse({
          baseUrl,
          playAudioUrl,
          fallbackSayText: errMsg,
          hangup: true,
        })
      );
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  if (isProduction && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
