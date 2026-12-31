import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Loader2,
  MessageCircle,
  MessageSquare,
  Mic,
  Phone,
  PhoneCall,
  PhoneOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  formatBdt,
} from '../lib/format';
import { PlaceOrderInput, placeOrderAtomic } from '../lib/storeService';

interface SavedOrderBadge {
  orderNumber: string;
  customerName: string;
  phone: string;
  address: string;
  deliveryArea: 'inside_dhaka' | 'outside_dhaka';
  deliveryCharge: number;
  paymentMethod: 'cod' | 'bkash' | 'nagad';
  subtotal: number;
  discountAmount: number;
  total: number;
  items: PlaceOrderInput['items'];
}

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  savedOrder?: SavedOrderBadge;
}

const MEMORY_STORAGE_KEY = 'nikhad_ai_memory_v1';
const SELECTED_BN_VOICE_KEY = 'nikhad_bn_voice_uri_v1';
const VOICE_NAME_BN = 'সুমাইয়া';
const VOICE_SHORT_BN = 'সু';

const FEMALE_BN_VOICE_RE =
  /nabanita|tanishaa?|piya|female|woman|lady|girl|sushmita|ananya|zira|heera|kalpana|priya|lekha|shreya|ritu|meera|nisha|pooja/i;
const MALE_BN_VOICE_RE =
  /bashkar|pradeep|hemant|\bmale\b|\bman\b|\bboy\b|ravi|arjun|rahul|rohan|amit|sujoy|gentleman|guy/i;

function pickBestBengaliFemaleVoice(voices: SpeechSynthesisVoice[], preferredURI: string) {
  const bnVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('bn'));
  if (bnVoices.length === 0) {
    return {
      picked: undefined as SpeechSynthesisVoice | undefined,
      isConfirmedFemale: false,
      isMaleFallback: false,
      userPicked: false,
      bnVoices,
    };
  }

  if (preferredURI) {
    const chosen = bnVoices.find((v) => v.voiceURI === preferredURI);
    if (chosen) {
      const isFemale = FEMALE_BN_VOICE_RE.test(chosen.name);
      const isMale = !isFemale && MALE_BN_VOICE_RE.test(chosen.name);
      return {
        picked: chosen,
        isConfirmedFemale: isFemale,
        isMaleFallback: isMale,
        userPicked: true,
        bnVoices,
      };
    }
  }

  const femaleBnBd = bnVoices.find(
    (v) => v.lang.toLowerCase() === 'bn-bd' && FEMALE_BN_VOICE_RE.test(v.name)
  );
  const femaleAny =
    femaleBnBd || bnVoices.find((v) => FEMALE_BN_VOICE_RE.test(v.name));
  if (femaleAny) {
    return {
      picked: femaleAny,
      isConfirmedFemale: true,
      isMaleFallback: false,
      userPicked: false,
      bnVoices,
    };
  }

  const nonMale = bnVoices.filter((v) => !MALE_BN_VOICE_RE.test(v.name));
  if (nonMale.length > 0) {
    const preferredNonMale =
      nonMale.find((v) => v.lang.toLowerCase() === 'bn-bd') || nonMale[0];
    return {
      picked: preferredNonMale,
      isConfirmedFemale: false,
      isMaleFallback: false,
      userPicked: false,
      bnVoices,
    };
  }

  const lastResort =
    bnVoices.find((v) => v.lang.toLowerCase() === 'bn-bd') || bnVoices[0];
  return {
    picked: lastResort,
    isConfirmedFemale: false,
    isMaleFallback: true,
    userPicked: false,
    bnVoices,
  };
}

const QUICK_PROMPTS = [
  'কোন মধুটা ভালো হবে?',
  'ডেলিভারি চার্জ কত?',
  'আমি অর্ডার করতে চাই',
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('অডিও পড়া যায়নি'));
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

function formatCallDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function VoiceAssistant() {
  const {
    route,
    categories,
    products,
    combos,
    infoPages,
    settings,
    cart,
    user,
    userProfile,
    navigate,
    showToast,
  } = useStore();
  const brandName = settings.brandName || 'নিখাঁদ ফুড';

  const makeGreeting = (name: string): AssistantMessage => ({
    id: 'greeting',
    role: 'assistant',
    text: `আসসালামু আলাইকুম! আমি সুমাইয়া (Sumaiya), ${name} থেকে বলছি। কোনো পণ্যের দাম জানতে বা অর্ডার করতে চাইলে নির্দ্বিধায় বলুন, আমি আছি আপনার সাথে।`,
  });

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'chat' | 'call'>('chat');
  const [callActive, setCallActive] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [lastCallCaption, setLastCallCaption] = useState<{ user?: string; ai?: string }>({});

  const [messages, setMessages] = useState<AssistantMessage[]>(() => {
    try {
      const raw = localStorage.getItem(MEMORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AssistantMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.slice(-24);
        }
      }
    } catch {
      // ignore storage errors
    }
    return [makeGreeting(brandName)];
  });

  const [inputText, setInputText] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [handsFreeCall, setHandsFreeCall] = useState(true);
  const [status, setStatus] = useState<'idle' | 'recording' | 'transcribing' | 'thinking' | 'speaking' | 'saving'>('idle');
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [loadingAudioMsgId, setLoadingAudioMsgId] = useState<string | null>(null);
  const [latestSavedOrder, setLatestSavedOrder] = useState<SavedOrderBadge | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const messagesRef = useRef<AssistantMessage[]>(messages);
  const callActiveRef = useRef<boolean>(false);
  const handsFreeRef = useRef<boolean>(true);
  const vadCtxRef = useRef<AudioContext | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const vadMaxTimerRef = useRef<number | null>(null);
  const autoListenTimerRef = useRef<number | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const browserFallbackUntilRef = useRef<number>(0);
  const studioPreviewCacheRef = useRef<{ data: string; mimeType: string } | null>(null);
  const [usingBrowserVoice, setUsingBrowserVoice] = useState(false);
  const [missingBengaliVoice, setMissingBengaliVoice] = useState(false);
  const [onlyGenericVoice, setOnlyGenericVoice] = useState(false);
  const [bnVoiceList, setBnVoiceList] = useState<
    { name: string; lang: string; voiceURI: string }[]
  >([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>(() => {
    try {
      return localStorage.getItem(SELECTED_BN_VOICE_KEY) || '';
    } catch {
      return '';
    }
  });
  const selectedVoiceURIRef = useRef<string>(selectedVoiceURI);

  useEffect(() => {
    selectedVoiceURIRef.current = selectedVoiceURI;
  }, [selectedVoiceURI]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const result = pickBestBengaliFemaleVoice(voices, selectedVoiceURIRef.current);
        setBnVoiceList(
          result.bnVoices.map((v) => ({ name: v.name, lang: v.lang, voiceURI: v.voiceURI }))
        );
        setMissingBengaliVoice(result.bnVoices.length === 0);
        setOnlyGenericVoice(
          result.bnVoices.length > 0 && !result.isConfirmedFemale && !result.userPicked
        );
      }
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, [selectedVoiceURI]);

  useEffect(() => {
    callActiveRef.current = callActive;
  }, [callActive]);

  useEffect(() => {
    handsFreeRef.current = handsFreeCall;
  }, [handsFreeCall]);

  useEffect(() => {
    messagesRef.current = messages;
    try {
      const toStore = messages.filter((m) => !m.isError).slice(-24);
      localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(toStore));
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  useEffect(() => {
    if (!callActive) {
      setCallSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callActive]);

  // Full live app memory passed to AI
  const storeContext = useMemo(
    () => ({
      brandName,
      brandTagline: settings.brandTagline,
      phone: settings.phone,
      whatsapp: settings.whatsapp,
      address: settings.address,
      insideDhakaCharge: settings.insideDhakaCharge,
      outsideDhakaCharge: settings.outsideDhakaCharge,
      bkashNumber: settings.bkashNumber,
      nagadNumber: settings.nagadNumber,
      categories: categories.slice(0, 20).map((c) => ({
        nameBn: c.nameBn,
        nameEn: c.nameEn,
        slug: c.slug,
        subcategories: c.subcategories,
      })),
      products: products.slice(0, 60).map((p) => ({
        id: p.id,
        nameBn: p.nameBn,
        nameEn: p.nameEn,
        category: p.categorySlug,
        description: (p.description || '').slice(0, 140),
        badge: p.badge,
        price: p.price,
        oldPrice: p.oldPrice,
        stock: p.stock,
        variants: p.variants.slice(0, 6).map((v) => ({
          id: v.id,
          label: v.label,
          price: v.price,
          stock: v.stock,
        })),
      })),
      combos: combos
        .filter((c) => c.active)
        .slice(0, 20)
        .map((c) => ({
          id: c.id,
          titleBn: c.titleBn,
          titleEn: c.titleEn,
          itemsSummary: c.itemsSummary,
          description: (c.description || '').slice(0, 120),
          price: c.price,
          oldPrice: c.oldPrice,
          stock: c.stock,
        })),
      infoPages: Object.values(infoPages).map((pg) => ({
        slug: pg.slug,
        titleBn: pg.titleBn,
        summary: (pg.sections || [])
          .map((s) => `${s.heading}: ${s.body}`)
          .join(' | ')
          .slice(0, 260),
      })),
      customer: user
        ? {
            displayName: userProfile?.displayName || user.displayName || '',
            phone: userProfile?.phone || '',
            address: userProfile?.address || '',
          }
        : undefined,
      cartItems: cart.slice(0, 15).map((it) => ({
        nameBn: it.nameBn,
        variantLabel: it.variantLabel,
        price: it.price,
        quantity: it.quantity,
      })),
    }),
    [brandName, settings, categories, products, combos, infoPages, user, userProfile, cart]
  );

  useEffect(() => {
    if (open && mode === 'chat') {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, status, open, mode]);

  const clearVadMonitoring = () => {
    if (vadRafRef.current !== null) {
      window.cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = null;
    }
    if (vadMaxTimerRef.current !== null) {
      window.clearTimeout(vadMaxTimerRef.current);
      vadMaxTimerRef.current = null;
    }
    if (vadCtxRef.current) {
      void vadCtxRef.current.close().catch(() => {});
      vadCtxRef.current = null;
    }
  };

  const clearAutoListenTimer = () => {
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
  };

  const stopAudio = () => {
    clearAutoListenTimer();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    utteranceRef.current = null;
    setPlayingMsgId(null);
    setStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
  };

  const stopRecordingTracks = () => {
    clearVadMonitoring();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearAutoListenTimer();
      stopAudio();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      stopRecordingTracks();
    };
  }, []);

  if (route.page === 'admin') {
    return null;
  }

  const scheduleAutoListenAfterReply = () => {
    clearAutoListenTimer();
    if (!callActiveRef.current || !handsFreeRef.current) return;
    autoListenTimerRef.current = window.setTimeout(() => {
      if (callActiveRef.current && handsFreeRef.current) {
        void startRecording('call', true);
      }
    }, 120);
  };

  const playBase64Audio = async (
    msgId: string,
    audioBase64: string,
    mimeType: string,
    autoListenAfter = false
  ) => {
    stopAudio();
    const audio = new Audio(`data:${mimeType || 'audio/wav'};base64,${audioBase64}`);
    audioRef.current = audio;
    setPlayingMsgId(msgId);
    setStatus('speaking');
    audio.onended = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      setPlayingMsgId(null);
      setStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
      if (autoListenAfter) {
        scheduleAutoListenAfterReply();
      }
    };
    audio.onerror = () => {
      setPlayingMsgId(null);
      setStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
      if (autoListenAfter) {
        scheduleAutoListenAfterReply();
      }
    };
    await audio.play();
  };

  const cleanTextForBrowserSpeech = (raw: string): string =>
    raw
      .replace(/৳\s*([0-9০-৯,]+)/g, '$1 টাকা')
      .replace(/BB-([0-9]+)/gi, 'বি বি $1')
      .replace(/×/g, ' গুণ ')
      .replace(/\*\*|\*|#+|`+/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const speakWithBrowserVoice = (
    msgId: string,
    text: string,
    autoListenAfter = false,
    overrideVoiceURI?: string
  ) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setPlayingMsgId(null);
      setStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
      if (autoListenAfter) scheduleAutoListenAfterReply();
      return;
    }

    stopAudio();
    const clean = cleanTextForBrowserSpeech(text);
    if (!clean) {
      if (autoListenAfter) scheduleAutoListenAfterReply();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(clean);
    const voices = window.speechSynthesis.getVoices();
    const preferredURI =
      overrideVoiceURI !== undefined ? overrideVoiceURI : selectedVoiceURIRef.current;
    const result = pickBestBengaliFemaleVoice(voices, preferredURI);
    const picked = result.picked;

    setBnVoiceList(
      result.bnVoices.map((v) => ({ name: v.name, lang: v.lang, voiceURI: v.voiceURI }))
    );

    if (picked) {
      utterance.voice = picked;
      utterance.lang = picked.lang;
      setMissingBengaliVoice(false);
      setOnlyGenericVoice(!result.isConfirmedFemale && !result.userPicked);
    } else {
      utterance.lang = 'bn-BD';
      if (voices.length > 0) setMissingBengaliVoice(true);
      setOnlyGenericVoice(false);
    }

    if (result.isConfirmedFemale) {
      utterance.rate = 0.99;
      utterance.pitch = 1.02;
    } else if (result.isMaleFallback) {
      utterance.rate = 0.98;
      utterance.pitch = 1.24;
    } else {
      utterance.rate = 0.98;
      utterance.pitch = 1.16;
    }

    utteranceRef.current = utterance;
    setUsingBrowserVoice(true);
    setPlayingMsgId(msgId);
    setStatus('speaking');

    const finish = () => {
      if (utteranceRef.current === utterance) {
        utteranceRef.current = null;
      }
      setPlayingMsgId(null);
      setStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
      if (autoListenAfter) {
        scheduleAutoListenAfterReply();
      }
    };

    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.speak(utterance);
  };

  const speakMessage = async (
    msgId: string,
    text: string,
    autoListenAfter = false,
    quality: 'fast' | 'studio' = 'fast'
  ) => {
    if (playingMsgId === msgId) {
      stopAudio();
      return;
    }
    stopAudio();

    if (quality === 'studio' && studioPreviewCacheRef.current) {
      setUsingBrowserVoice(false);
      await playBase64Audio(
        msgId,
        studioPreviewCacheRef.current.data,
        studioPreviewCacheRef.current.mimeType,
        autoListenAfter
      ).catch(() => {
        speakWithBrowserVoice(msgId, text, autoListenAfter);
      });
      return;
    }

    if (Date.now() < browserFallbackUntilRef.current) {
      speakWithBrowserVoice(msgId, text, autoListenAfter);
      return;
    }

    setLoadingAudioMsgId(msgId);
    try {
      const res = await fetch('/api/assistant/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, persona: 'sumaiya', quality }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        ttsFallback?: boolean;
      };
      if (res.ok && data.audioBase64) {
        const mime = data.mimeType || 'audio/wav';
        browserFallbackUntilRef.current = 0;
        if (quality === 'studio') {
          studioPreviewCacheRef.current = { data: data.audioBase64, mimeType: mime };
        }
        setUsingBrowserVoice(false);
        await playBase64Audio(msgId, data.audioBase64, mime, autoListenAfter);
        return;
      }
      browserFallbackUntilRef.current = Date.now() + 2 * 60 * 1000;
      speakWithBrowserVoice(msgId, text, autoListenAfter);
    } catch {
      browserFallbackUntilRef.current = Date.now() + 2 * 60 * 1000;
      speakWithBrowserVoice(msgId, text, autoListenAfter);
    } finally {
      setLoadingAudioMsgId(null);
    }
  };

  const sendMessage = async (
    rawText: string,
    shouldSpeak: boolean,
    activeMode: 'chat' | 'call' = mode
  ) => {
    const text = rawText.trim();
    if (!text) return;

    stopAudio();
    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };
    const historySnapshot = messagesRef.current
      .filter((m) => m.id !== 'greeting' && !m.isError)
      .slice(-12)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (activeMode === 'call') {
      setLastCallCaption((prev) => ({ ...prev, user: text }));
    }
    setInputText('');
    setStatus('thinking');

    try {
      const wantInlineAudio = shouldSpeak && (activeMode === 'call' || autoSpeak);
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historySnapshot,
          storeContext,
          mode: activeMode,
          persona: 'sumaiya',
          includeAudio: wantInlineAudio && Date.now() >= browserFallbackUntilRef.current,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        orderDraft?: PlaceOrderInput;
        audioBase64?: string;
        mimeType?: string;
        ttsFallback?: boolean;
        error?: string;
      };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'উত্তর পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }

      let finalReply = data.reply;
      let savedOrder: SavedOrderBadge | undefined;

      if (data.orderDraft) {
        setStatus('saving');
        try {
          const { orderNumber } = await placeOrderAtomic(data.orderDraft);
          savedOrder = {
            orderNumber,
            customerName: data.orderDraft.customerName,
            phone: data.orderDraft.phone,
            address: data.orderDraft.address,
            deliveryArea: data.orderDraft.deliveryArea,
            deliveryCharge: data.orderDraft.deliveryCharge,
            paymentMethod: data.orderDraft.paymentMethod,
            subtotal: data.orderDraft.subtotal,
            discountAmount: data.orderDraft.discountAmount,
            total: data.orderDraft.total,
            items: data.orderDraft.items,
          };
          setLatestSavedOrder(savedOrder);
          finalReply = `ধন্যবাদ ${savedOrder.customerName}! আপনার অর্ডারটি সফলভাবে স্টোরে জমা হয়েছে। অর্ডার নম্বর: ${orderNumber}, মোট মূল্য: ${formatBdt(savedOrder.total)}।`;
          showToast(`অর্ডার সংরক্ষিত হয়েছে (${orderNumber})`);
        } catch (orderErr) {
          console.error('AI order save failed:', orderErr);
          finalReply =
            'অর্ডারের তথ্য পেয়েছি, কিন্তু স্টোরে সংরক্ষণ করার সময় সমস্যা হয়েছে। অনুগ্রহ করে চেকআউট পেজ অথবা WhatsApp-এ অর্ডার করুন।';
        }
      }

      const replyMsg: AssistantMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: finalReply,
        savedOrder,
      };
      setMessages((prev) => [...prev, replyMsg]);
      if (activeMode === 'call') {
        setLastCallCaption((prev) => ({ ...prev, ai: finalReply }));
      }
      setStatus('idle');
      if (wantInlineAudio) {
        if (data.audioBase64 && !data.orderDraft) {
          browserFallbackUntilRef.current = 0;
          setUsingBrowserVoice(false);
          void playBase64Audio(
            replyMsg.id,
            data.audioBase64,
            data.mimeType || 'audio/wav',
            activeMode === 'call'
          ).catch(() => {
            speakWithBrowserVoice(replyMsg.id, replyMsg.text, activeMode === 'call');
          });
        } else if (data.ttsFallback) {
          browserFallbackUntilRef.current = Date.now() + 2 * 60 * 1000;
          speakWithBrowserVoice(replyMsg.id, replyMsg.text, activeMode === 'call');
        } else if (Date.now() < browserFallbackUntilRef.current) {
          speakWithBrowserVoice(replyMsg.id, replyMsg.text, activeMode === 'call');
        } else {
          void speakMessage(replyMsg.id, replyMsg.text, activeMode === 'call');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'সংযোগে সমস্যা হয়েছে।';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: msg,
          isError: true,
        },
      ]);
      if (activeMode === 'call') {
        setLastCallCaption((prev) => ({ ...prev, ai: msg }));
      }
      setStatus('idle');
    }
  };

  const startRecording = async (activeMode: 'chat' | 'call' = mode, autoSilenceStop = false) => {
    clearAutoListenTimer();
    stopAudio();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      const msg = 'আপনার ব্রাউজার ভয়েস রেকর্ডিং সমর্থন করছে না। অনুগ্রহ করে লিখে মেসেজ করুন।';
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', text: msg, isError: true },
      ]);
      if (activeMode === 'call') {
        setLastCallCaption({ ai: msg });
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      let speechDetected = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stopRecordingTracks();
        const blobType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: blobType });
        chunksRef.current = [];

        if (activeMode === 'call' && !callActiveRef.current) {
          setStatus('idle');
          return;
        }

        if (blob.size < 400 || (autoSilenceStop && !speechDetected)) {
          setStatus('idle');
          if (activeMode === 'call' && callActiveRef.current && handsFreeRef.current) {
            scheduleAutoListenAfterReply();
          }
          return;
        }

        setStatus('thinking');
        try {
          const audioBase64 = await blobToBase64(blob);
          const historySnapshot = messagesRef.current
            .filter((m) => m.id !== 'greeting' && !m.isError)
            .slice(-8)
            .map((m) => ({ role: m.role, text: m.text }));

          // Single fast round-trip: transcribe -> Gemini reply -> voice audio
          const res = await fetch('/api/assistant/voice-turn', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: blobType,
              history: historySnapshot,
              storeContext,
              mode: activeMode,
              persona: 'sumaiya',
            }),
          });
          const data = (await res.json()) as {
            transcript?: string;
            reply?: string;
            orderDraft?: PlaceOrderInput;
            audioBase64?: string;
            mimeType?: string;
            ttsFallback?: boolean;
            error?: string;
          };
          if (!res.ok) {
            throw new Error(data.error || 'ভয়েস বোঝা যায়নি।');
          }
          const transcript = (data.transcript || '').trim();
          if (!transcript) {
            setStatus('idle');
            if (activeMode === 'call' && callActiveRef.current && handsFreeRef.current) {
              scheduleAutoListenAfterReply();
              return;
            }
            const msg = 'কোনো কথা স্পষ্ট শোনা যায়নি। আবার চেষ্টা করুন।';
            setMessages((prev) => [
              ...prev,
              { id: `e-${Date.now()}`, role: 'assistant', text: msg, isError: true },
            ]);
            if (activeMode === 'call') {
              setLastCallCaption((prev) => ({ ...prev, ai: msg }));
            }
            return;
          }

          const userMsg: AssistantMessage = {
            id: `u-${Date.now()}`,
            role: 'user',
            text: transcript,
          };
          setMessages((prev) => [...prev, userMsg]);
          if (activeMode === 'call') {
            setLastCallCaption((prev) => ({ ...prev, user: transcript }));
          }

          let finalReply = data.reply || '';
          let savedOrder: SavedOrderBadge | undefined;
          if (data.orderDraft) {
            setStatus('saving');
            try {
              const { orderNumber } = await placeOrderAtomic(data.orderDraft);
              savedOrder = {
                orderNumber,
                customerName: data.orderDraft.customerName,
                phone: data.orderDraft.phone,
                address: data.orderDraft.address,
                deliveryArea: data.orderDraft.deliveryArea,
                deliveryCharge: data.orderDraft.deliveryCharge,
                paymentMethod: data.orderDraft.paymentMethod,
                subtotal: data.orderDraft.subtotal,
                discountAmount: data.orderDraft.discountAmount,
                total: data.orderDraft.total,
                items: data.orderDraft.items,
              };
              setLatestSavedOrder(savedOrder);
              finalReply = `ধন্যবাদ ${savedOrder.customerName}! আপনার অর্ডারটি সফলভাবে স্টোরে জমা হয়েছে। অর্ডার নম্বর: ${orderNumber}, মোট মূল্য: ${formatBdt(savedOrder.total)}।`;
              showToast(`অর্ডার সংরক্ষিত হয়েছে (${orderNumber})`);
            } catch (orderErr) {
              console.error('AI voice order save failed:', orderErr);
              finalReply =
                'অর্ডারের তথ্য পেয়েছি, কিন্তু স্টোরে সংরক্ষণ করার সময় সমস্যা হয়েছে। অনুগ্রহ করে চেকআউট পেজ অথবা WhatsApp-এ অর্ডার করুন।';
            }
          }

          if (finalReply) {
            const replyMsg: AssistantMessage = {
              id: `a-${Date.now()}`,
              role: 'assistant',
              text: finalReply,
              savedOrder,
            };
            setMessages((prev) => [...prev, replyMsg]);
            if (activeMode === 'call') {
              setLastCallCaption((prev) => ({ ...prev, ai: finalReply }));
            }
            setStatus('idle');
            if (activeMode === 'call' || autoSpeak) {
              if (data.audioBase64 && !data.orderDraft) {
                browserFallbackUntilRef.current = 0;
                setUsingBrowserVoice(false);
                void playBase64Audio(
                  replyMsg.id,
                  data.audioBase64,
                  data.mimeType || 'audio/wav',
                  activeMode === 'call'
                ).catch(() => {
                  speakWithBrowserVoice(replyMsg.id, replyMsg.text, activeMode === 'call');
                });
              } else if (data.ttsFallback) {
                browserFallbackUntilRef.current = Date.now() + 2 * 60 * 1000;
                speakWithBrowserVoice(replyMsg.id, replyMsg.text, activeMode === 'call');
              } else if (!data.audioBase64) {
                if (Date.now() < browserFallbackUntilRef.current) {
                  speakWithBrowserVoice(replyMsg.id, replyMsg.text, activeMode === 'call');
                } else {
                  void speakMessage(replyMsg.id, replyMsg.text, activeMode === 'call');
                }
              }
            }
          } else {
            setStatus('idle');
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'ভয়েস প্রসেস করতে সমস্যা হয়েছে।';
          setMessages((prev) => [
            ...prev,
            { id: `e-${Date.now()}`, role: 'assistant', text: msg, isError: true },
          ]);
          if (activeMode === 'call') {
            setLastCallCaption((prev) => ({ ...prev, ai: msg }));
          }
          setStatus('idle');
        }
      };

      recorder.start();
      setStatus('recording');

      // Hands-free silence detection so active calls flow like a real phone conversation
      if (autoSilenceStop && typeof window.AudioContext !== 'undefined') {
        try {
          const ctx = new window.AudioContext();
          vadCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          const dataArr = new Uint8Array(analyser.fftSize);
          let lastLoudAt = Date.now();
          const startedAt = Date.now();

          const tick = () => {
            if (!recorderRef.current || recorderRef.current.state !== 'recording') return;
            analyser.getByteTimeDomainData(dataArr);
            let sumSq = 0;
            for (let i = 0; i < dataArr.length; i += 1) {
              const norm = (dataArr[i] - 128) / 128;
              sumSq += norm * norm;
            }
            const rms = Math.sqrt(sumSq / dataArr.length);
            const now = Date.now();
            if (rms > 0.025) {
              speechDetected = true;
              lastLoudAt = now;
            }
            if (speechDetected && now - lastLoudAt > 750) {
              recorderRef.current.stop();
              return;
            }
            if (!speechDetected && now - startedAt > 9000) {
              recorderRef.current.stop();
              return;
            }
            vadRafRef.current = window.requestAnimationFrame(tick);
          };
          vadRafRef.current = window.requestAnimationFrame(tick);

          vadMaxTimerRef.current = window.setTimeout(() => {
            if (recorderRef.current && recorderRef.current.state === 'recording') {
              recorderRef.current.stop();
            }
          }, 25000);
        } catch {
          // Graceful fallback to manual tap-to-stop if AudioContext isn't permitted
        }
      }
    } catch {
      stopRecordingTracks();
      const msg = 'মাইক্রোফোন ব্যবহারের অনুমতি পাওয়া যায়নি। ব্রাউজার থেকে অনুমতি দিন অথবা লিখে প্রশ্ন করুন।';
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', text: msg, isError: true },
      ]);
      if (activeMode === 'call') {
        setLastCallCaption({ ai: msg });
      }
      setStatus('idle');
    }
  };

  const stopRecording = () => {
    clearVadMonitoring();
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  const startCall = () => {
    setMode('call');
    setCallActive(true);
    callActiveRef.current = true;
    setCallSeconds(0);
    setLatestSavedOrder(null);
    // Warm up mobile speechSynthesis on user gesture so Bengali voice always plays reliably
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
    const welcome = `হ্যালো, আসসালামু আলাইকুম! ${brandName} থেকে ${VOICE_NAME_BN} বলছি। জি বলুন, আজ আপনাকে কীভাবে সাহায্য করতে পারি?`;
    setLastCallCaption({ ai: welcome });
    void speakMessage(`call-greet-${Date.now()}`, welcome, true);
  };

  const endCall = () => {
    callActiveRef.current = false;
    clearAutoListenTimer();
    stopAudio();
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
    stopRecordingTracks();
    setCallActive(false);
    setStatus('idle');
  };

  const handleClose = () => {
    endCall();
    setOpen(false);
  };

  const handleReset = () => {
    stopAudio();
    setLatestSavedOrder(null);
    const fresh = [makeGreeting(brandName)];
    setMessages(fresh);
    setLastCallCaption({});
    try {
      localStorage.removeItem(MEMORY_STORAGE_KEY);
    } catch {
      // ignore
    }
    setStatus('idle');
  };

  const statusLabel =
    status === 'recording'
      ? 'শুনছি... কথা শেষ হলে আবার চাপুন'
      : status === 'transcribing'
      ? 'আপনার কথা বোঝা হচ্ছে...'
      : status === 'thinking'
      ? 'উত্তর ভাবছি...'
      : status === 'saving'
      ? 'অর্ডার স্টোরে জমা হচ্ছে...'
      : status === 'speaking'
      ? 'বাংলায় বলছি...'
      : null;

  const callUrl = `tel:${settings.phone.replace(/[^0-9+]/g, '')}`;

  const renderOrderCard = (ord: SavedOrderBadge) => (
    <div className="mt-2.5 rounded-xl bg-[#EFF6F1] border border-brand/25 p-3 text-xs text-slate-800 space-y-1.5">
      <div className="flex items-center gap-1.5 text-brand font-bold">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>অর্ডার স্টোরে জমা হয়েছে!</span>
      </div>
      <p className="tabular-nums">
        <strong>অর্ডার নম্বর:</strong> {ord.orderNumber}
      </p>
      <p className="tabular-nums">
        <strong>মোট:</strong> {formatBdt(ord.total)} (ডেলিভারি {formatBdt(ord.deliveryCharge)})
      </p>
      <div className="flex flex-wrap gap-1.5 pt-1">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            navigate({ page: 'track-order', orderNumber: ord.orderNumber });
          }}
          className="px-2.5 py-1 rounded-lg bg-brand text-white text-[11px] font-semibold hover:bg-brand-dark"
        >
          অর্ডার ট্র্যাক করুন
        </button>
        <a
          href={buildWhatsAppUrl(
            settings.whatsapp,
            buildWhatsAppOrderMessage({
              brandName,
              orderNumber: ord.orderNumber,
              customerName: ord.customerName,
              phone: ord.phone,
              address: ord.address,
              deliveryArea: ord.deliveryArea,
              deliveryCharge: ord.deliveryCharge,
              paymentMethod: ord.paymentMethod,
              subtotal: ord.subtotal,
              discountAmount: ord.discountAmount,
              total: ord.total,
              items: ord.items,
            })
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="px-2.5 py-1 rounded-lg bg-[#25D366] text-white text-[11px] font-semibold hover:brightness-95 inline-flex items-center gap-1"
        >
          <MessageCircle className="w-3 h-3" />
          WhatsApp-এ পাঠান
        </a>
      </div>
    </div>
  );

  return (
    <>
      {/* Floating AI Call & Chat Trigger */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="AI কল ও চ্যাট সহকারী খুলুন"
          className="fixed right-3.5 bottom-[184px] lg:right-6 lg:bottom-[136px] z-30 h-11 lg:h-12 px-3 lg:px-4 rounded-full bg-brand text-white shadow-xl ring-4 ring-accent/25 hover:bg-brand-dark transition-transform hover:scale-105 flex items-center gap-2"
        >
          <PhoneCall className="w-5 h-5 text-accent shrink-0" />
          <span className="hidden lg:inline text-xs font-bold whitespace-nowrap">
            সুমাইয়া · AI কল
          </span>
        </button>
      )}

      {/* Assistant Drawer / Floating Panel */}
      {open && (
        <div
          className="fixed inset-0 z-50 sm:inset-auto sm:right-6 sm:bottom-6 sm:w-[400px] sm:h-[600px] flex flex-col justify-end sm:block"
          role="dialog"
          aria-modal="true"
          aria-label="AI ভয়েস কল ও চ্যাট সহকারী"
        >
          <div
            className="absolute inset-0 bg-black/45 sm:hidden"
            onClick={handleClose}
          />

          <div className="relative bg-white w-full h-[85vh] max-h-[640px] sm:h-full rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            {/* Header */}
            <div className="bg-brand text-white px-4 pt-3.5 pb-2.5 shrink-0 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Bot className="w-5 h-5 text-accent" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">
                      {VOICE_NAME_BN} (Sumaiya) · {brandName}
                    </p>
                    <p className="text-[11px] text-white/80 truncate">
                      সরাসরি বাংলা নারী কণ্ঠে কথা বলুন ও অর্ডার করুন
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {mode === 'chat' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (autoSpeak) stopAudio();
                        setAutoSpeak((v) => !v);
                      }}
                      aria-label={autoSpeak ? 'অটো ভয়েস বন্ধ করুন' : 'অটো ভয়েস চালু করুন'}
                      className="w-8.5 h-8.5 rounded-xl hover:bg-white/15 flex items-center justify-center"
                    >
                      {autoSpeak ? (
                        <Volume2 className="w-4.5 h-4.5" />
                      ) : (
                        <VolumeX className="w-4.5 h-4.5 opacity-75" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleReset}
                    aria-label="নতুন কথোপকথন শুরু করুন"
                    title="নতুন চ্যাট"
                    className="w-8.5 h-8.5 rounded-xl hover:bg-white/15 flex items-center justify-center"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label="সহকারী বন্ধ করুন"
                    className="w-8.5 h-8.5 rounded-xl hover:bg-white/15 flex items-center justify-center"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Mode Switch Tabs: Chat vs AI Call */}
              <div className="grid grid-cols-2 gap-1.5 bg-white/10 p-1 rounded-xl text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    endCall();
                    setMode('chat');
                  }}
                  className={`h-8 rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'chat' ? 'bg-white text-brand' : 'text-white/85 hover:bg-white/10'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>মেসেজ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('call');
                  }}
                  className={`h-8 rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'call' ? 'bg-accent text-white' : 'text-white/85 hover:bg-white/10'
                  }`}
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>AI কল</span>
                </button>
              </div>
            </div>

            {/* CALL MODE */}
            {mode === 'call' ? (
              <div className="flex-1 flex flex-col justify-between p-5 bg-gradient-to-b from-brand-dark via-brand to-[#0E3A20] text-white overflow-y-auto">
                <div className="text-center space-y-2.5 pt-2">
                  <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
                    {callActive && (status === 'speaking' || status === 'recording') && (
                      <span
                        className={`absolute inset-0 rounded-full animate-ping opacity-35 ${
                          status === 'recording' ? 'bg-rose-400' : 'bg-accent'
                        }`}
                      />
                    )}
                    <div className="relative w-20 h-20 rounded-full bg-white/15 border-2 border-white/35 flex items-center justify-center shadow-lg">
                      <span className="text-2xl font-extrabold text-accent tracking-tight">
                        {VOICE_SHORT_BN}
                      </span>
                    </div>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold">
                      {VOICE_NAME_BN} (Sumaiya) · {brandName}
                    </h2>
                    <p className="text-xs text-white/80 tabular-nums mt-0.5">
                      {callActive
                        ? statusLabel || `কল সংযুক্ত · ${formatCallDuration(callSeconds)}`
                        : 'কল শুরু করলে সরাসরি সুমাইয়ার সাথে বাংলায় কথা হবে'}
                    </p>
                  </div>

                  {/* Single female voice preview (tries studio Sumaiya first, falls back cleanly) */}
                  {!callActive && (
                    <div className="flex flex-col items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={loadingAudioMsgId !== null}
                        onClick={() => {
                          const sample = `আসসালামু আলাইকুম! আমি ${VOICE_NAME_BN} বলছি, ${brandName} থেকে। আপনার কীভাবে সাহায্য করতে পারি?`;
                          setLastCallCaption({ ai: sample });
                          void speakMessage('preview-sumaiya', sample, false, 'studio');
                        }}
                        className="px-3.5 py-1.5 rounded-full text-[11px] font-semibold bg-white/15 hover:bg-white/25 disabled:opacity-70 text-white inline-flex items-center gap-1.5 transition-colors"
                      >
                        {loadingAudioMsgId === 'preview-sumaiya' ? (
                          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>সুমাইয়ার কণ্ঠ শুনুন (Sumaiya)</span>
                      </button>

                      {bnVoiceList.length > 1 && (
                        <select
                          aria-label="বাংলা কণ্ঠ বাছাই করুন"
                          value={selectedVoiceURI}
                          onChange={(e) => {
                            const uri = e.target.value;
                            setSelectedVoiceURI(uri);
                            selectedVoiceURIRef.current = uri;
                            try {
                              if (uri) {
                                localStorage.setItem(SELECTED_BN_VOICE_KEY, uri);
                              } else {
                                localStorage.removeItem(SELECTED_BN_VOICE_KEY);
                              }
                            } catch {
                              // ignore storage errors
                            }
                            const sample = `হ্যালো! আমি ${VOICE_NAME_BN} বলছি, আপনার কীভাবে সাহায্য করতে পারি?`;
                            setLastCallCaption({ ai: sample });
                            speakWithBrowserVoice(
                              `preview-sumaiya-${Date.now()}`,
                              sample,
                              false,
                              uri
                            );
                          }}
                          className="max-w-full bg-white/10 text-white border border-white/25 rounded-lg px-2.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-white/40"
                        >
                          <option value="" className="text-slate-900">
                            স্বয়ংক্রিয় নারী কণ্ঠ (প্রস্তাবিত)
                          </option>
                          {bnVoiceList.map((v) => (
                            <option
                              key={v.voiceURI}
                              value={v.voiceURI}
                              className="text-slate-900"
                            >
                              {v.name} ({v.lang})
                            </option>
                          ))}
                        </select>
                      )}

                      {usingBrowserVoice && onlyGenericVoice && (
                        <p className="text-[10px] text-amber-200/90 text-center max-w-[260px] leading-snug">
                          এই ডিভাইসে আলাদা বাংলা নারী কণ্ঠ নেই — Microsoft Edge (Nabanita) বা iPhone/Mac (Piya)-এ আসল নারী কণ্ঠ পাবেন।
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Caption Card */}
                <div className="my-3.5 space-y-2.5">
                  {lastCallCaption.user && (
                    <div className="bg-white/10 border border-white/15 rounded-2xl px-3.5 py-2.5 text-xs text-white/95">
                      <span className="text-white/60 block text-[10px] mb-0.5">আপনি বলেছেন</span>
                      {lastCallCaption.user}
                    </div>
                  )}
                  {lastCallCaption.ai && (
                    <div className="bg-white text-slate-900 rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-md">
                      <span className="text-brand font-semibold block text-[10px] mb-0.5">
                        {VOICE_NAME_BN}
                      </span>
                      {lastCallCaption.ai}
                    </div>
                  )}
                  {latestSavedOrder && (
                    <div className="text-left">{renderOrderCard(latestSavedOrder)}</div>
                  )}
                </div>

                {/* Call Controls */}
                <div className="space-y-2.5 pb-1">
                  {!callActive ? (
                    <button
                      type="button"
                      onClick={startCall}
                      className="w-full h-13 rounded-2xl bg-[#25D366] text-white font-bold text-sm hover:brightness-95 flex items-center justify-center gap-2 shadow-lg"
                    >
                      <PhoneCall className="w-5 h-5" />
                      <span>{VOICE_NAME_BN}-কে কল করুন</span>
                    </button>
                  ) : (
                    <>
                      <div className="flex items-center justify-center gap-5">
                        <button
                          type="button"
                          disabled={status === 'transcribing' || status === 'thinking' || status === 'saving'}
                          onClick={() => {
                            if (status === 'recording') {
                              stopRecording();
                            } else {
                              void startRecording('call', handsFreeCall);
                            }
                          }}
                          aria-label={status === 'recording' ? 'কথা শেষ করে পাঠান' : 'কথা বলুন'}
                          className={`w-16 h-16 rounded-full flex items-center justify-center shadow-xl transition-all disabled:opacity-50 ${
                            status === 'recording'
                              ? 'bg-rose-500 text-white animate-pulse'
                              : 'bg-accent text-white hover:bg-accent-dark'
                          }`}
                        >
                          {status === 'recording' ? (
                            <Square className="w-6 h-6 fill-current" />
                          ) : status === 'transcribing' || status === 'thinking' || status === 'saving' ? (
                            <Loader2 className="w-6 h-6 animate-spin" />
                          ) : (
                            <Mic className="w-7 h-7" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={endCall}
                          aria-label="কল কাটুন"
                          className="w-16 h-16 rounded-full bg-rose-600 text-white hover:bg-rose-700 flex items-center justify-center shadow-xl"
                        >
                          <PhoneOff className="w-7 h-7" />
                        </button>
                      </div>

                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setHandsFreeCall((v) => !v)}
                          className={`text-[11px] font-medium px-2.5 py-1 rounded-full transition-colors ${
                            handsFreeCall
                              ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/35'
                              : 'bg-white/10 text-white/75 border border-white/15'
                          }`}
                        >
                          {handsFreeCall ? 'হ্যান্ডস-ফ্রি চালু (অটো শুনবে)' : 'ম্যানুয়াল মোড (চাপ দিয়ে বলুন)'}
                        </button>
                      </div>
                    </>
                  )}

                  {callActive && (
                    <p className="text-[11px] text-white/75 text-center">
                      {status === 'recording'
                        ? handsFreeCall
                          ? 'কথা বলুন—থামলে নিজেই পাঠিয়ে দেবে'
                          : 'কথা শেষ হলে লাল বাটনে চাপ দিন'
                        : handsFreeCall
                        ? 'কথা শেষ হলে মাইক নিজেই চালু হবে'
                        : 'কথা বলতে মাইক বাটনে চাপ দিন'}
                    </p>
                  )}
                  {missingBengaliVoice ? (
                    <p className="text-[10px] text-amber-200/90 text-center">
                      এই ব্রাউজারে বাংলা ভয়েস নেই—Microsoft Edge (Nabanita) বা iPhone/Mac (Piya)-এ আসল বাংলা নারী কণ্ঠ পাবেন
                    </p>
                  ) : usingBrowserVoice && onlyGenericVoice ? (
                    callActive && (
                      <p className="text-[10px] text-amber-200/90 text-center">
                        এই ডিভাইসে আলাদা বাংলা নারী কণ্ঠ নেই — Microsoft Edge (Nabanita) বা iPhone/Mac (Piya)-এ আসল নারী কণ্ঠ পাবেন।
                      </p>
                    )
                  ) : (
                    usingBrowserVoice && (
                      <p className="text-[10px] text-white/65 text-center">
                        আনলিমিটেড বাংলা নারী কণ্ঠ চালু আছে
                      </p>
                    )
                  )}

                  <a
                    href={callUrl}
                    className="w-full h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>সরাসরি ফোনে কথা বলুন ({settings.phone})</span>
                  </a>
                </div>
              </div>
            ) : (
              <>
                {/* CHAT MODE */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F6F9F6]">
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const isPlaying = playingMsgId === msg.id;
                    const isLoadingAudio = loadingAudioMsgId === msg.id;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-xs ${
                            isUser
                              ? 'bg-brand text-white rounded-br-md'
                              : msg.isError
                              ? 'bg-rose-50 text-rose-700 border border-rose-200 rounded-bl-md'
                              : 'bg-white text-slate-800 border border-slate-200/80 rounded-bl-md'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                          {msg.savedOrder && renderOrderCard(msg.savedOrder)}
                          {!isUser && !msg.isError && (
                            <button
                              type="button"
                              onClick={() => void speakMessage(msg.id, msg.text)}
                              disabled={isLoadingAudio}
                              className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline disabled:opacity-60"
                            >
                              {isLoadingAudio ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isPlaying ? (
                                <Square className="w-3 h-3 fill-current" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {isPlaying ? 'থামান' : isLoadingAudio ? 'অডিও হচ্ছে...' : 'শুনুন'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {messages.length === 1 && status === 'idle' && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {QUICK_PROMPTS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => void sendMessage(q, autoSpeak, 'chat')}
                          className="px-3 py-1.5 rounded-full bg-white border border-brand/25 text-brand text-xs font-medium hover:bg-[#EFF6F1] transition-colors"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  )}

                  {statusLabel && (
                    <div className="flex items-center gap-2 text-xs text-slate-600 px-1 py-1">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          status === 'recording'
                            ? 'bg-rose-500 animate-pulse'
                            : 'bg-accent animate-pulse'
                        }`}
                      />
                      <span>{statusLabel}</span>
                    </div>
                  )}

                  <div ref={scrollEndRef} />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendMessage(inputText, autoSpeak, 'chat');
                  }}
                  className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0 pb-safe"
                >
                  <button
                    type="button"
                    disabled={status === 'transcribing' || status === 'thinking' || status === 'saving'}
                    onClick={() => {
                      if (status === 'recording') {
                        stopRecording();
                      } else {
                        void startRecording('chat');
                      }
                    }}
                    aria-label={status === 'recording' ? 'রেকর্ডিং বন্ধ করে পাঠান' : 'কথা বলুন'}
                    className={`w-11 h-11 rounded-full shrink-0 flex items-center justify-center transition-all disabled:opacity-50 ${
                      status === 'recording'
                        ? 'bg-rose-600 text-white animate-pulse shadow-md'
                        : 'bg-accent text-white hover:bg-accent-dark shadow-xs'
                    }`}
                  >
                    {status === 'recording' ? (
                      <Square className="w-4.5 h-4.5 fill-current" />
                    ) : (
                      <Mic className="w-5 h-5" />
                    )}
                  </button>

                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    disabled={
                      status === 'recording' ||
                      status === 'transcribing' ||
                      status === 'thinking' ||
                      status === 'saving'
                    }
                    placeholder={status === 'recording' ? 'কথা বলুন...' : 'মেসেজ বা অর্ডার লিখুন...'}
                    className="flex-1 h-11 px-3.5 rounded-xl bg-[#F4F7F4] border border-slate-200 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:bg-white focus:border-brand disabled:opacity-60"
                  />

                  <button
                    type="submit"
                    disabled={
                      !inputText.trim() ||
                      status === 'recording' ||
                      status === 'transcribing' ||
                      status === 'thinking' ||
                      status === 'saving'
                    }
                    aria-label="মেসেজ পাঠান"
                    className="w-11 h-11 rounded-xl bg-brand text-white hover:bg-brand-dark flex items-center justify-center shrink-0 disabled:opacity-40 transition-colors"
                  >
                    {status === 'thinking' || status === 'saving' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Send className="w-4.5 h-4.5" />
                    )}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
