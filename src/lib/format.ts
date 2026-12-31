import { DeliveryArea, OrderStatus, PaymentMethod } from '../types';

export function formatBdt(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `৳${safe.toLocaleString('en-US')}`;
}

export function getDiscountPercent(price: number, oldPrice?: number): number {
  if (!oldPrice || oldPrice <= price || oldPrice <= 0) return 0;
  return Math.round(((oldPrice - price) / oldPrice) * 100);
}

export function sanitizePhoneDigits(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = sanitizePhoneDigits(raw || '');
  if (!digits) return '8801806885897';
  if (digits.startsWith('01') && digits.length === 11) {
    return `88${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(rawPhone: string, text?: string): string {
  const normalized = normalizeWhatsAppNumber(rawPhone);
  const base = `https://wa.me/${normalized}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export function safeExternalUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function safeImageUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed;
  }
  return safeExternalUrl(trimmed);
}

export interface WhatsAppOrderSummaryInput {
  brandName?: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  address: string;
  deliveryArea: DeliveryArea;
  deliveryCharge: number;
  paymentMethod: PaymentMethod;
  paymentPhone?: string;
  transactionId?: string;
  couponCode?: string;
  subtotal: number;
  discountAmount: number;
  total: number;
  items: {
    nameBn: string;
    variantLabel: string;
    price: number;
    quantity: number;
  }[];
}

export function buildWhatsAppOrderMessage(order: WhatsAppOrderSummaryInput): string {
  const lines: string[] = [
    `🛒 নতুন অর্ডার — ${order.brandName || 'নিখাঁদ ফুড'}`,
    `অর্ডার নম্বর: ${order.orderNumber}`,
    '',
    `👤 নাম: ${order.customerName}`,
    `📞 মোবাইল: ${order.phone}`,
    `📍 ঠিকানা: ${order.address}`,
    `🚚 এলাকা: ${deliveryAreaLabel(order.deliveryArea)}`,
    '',
    '📦 পণ্যের তালিকা:',
  ];
  for (const item of order.items) {
    lines.push(
      `• ${item.nameBn} (${item.variantLabel}) × ${item.quantity} = ${formatBdt(
        item.price * item.quantity
      )}`
    );
  }
  lines.push('');
  lines.push(`সাবটোটাল: ${formatBdt(order.subtotal)}`);
  if (order.discountAmount > 0) {
    lines.push(
      `কুপন ছাড়${order.couponCode ? ` (${order.couponCode})` : ''}: -${formatBdt(
        order.discountAmount
      )}`
    );
  }
  lines.push(`ডেলিভারি চার্জ: ${formatBdt(order.deliveryCharge)}`);
  lines.push(`💰 সর্বমোট বিল: ${formatBdt(order.total)}`);
  lines.push(`💳 পেমেন্ট মাধ্যম: ${paymentMethodLabel(order.paymentMethod)}`);
  if (order.paymentPhone) {
    lines.push(`পেমেন্ট নম্বর: ${order.paymentPhone}`);
  }
  if (order.transactionId) {
    lines.push(`Transaction ID: ${order.transactionId}`);
  }
  return lines.join('\n');
}

export function buildTrackingKey(orderNumber: string, phone: string): string {
  return `${orderNumber.trim().toUpperCase()}_${sanitizePhoneDigits(phone)}`;
}

export function generateOrderNumber(): string {
  const suffix = Math.floor(100000 + Math.random() * 900000);
  return `BB-${suffix}`;
}

export function deliveryAreaLabel(area: DeliveryArea): string {
  return area === 'inside_dhaka' ? 'ঢাকার ভেতরে (Inside Dhaka)' : 'ঢাকার বাইরে (Outside Dhaka)';
}

export function paymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'cod':
      return 'ক্যাশ অন ডেলিভারি (Cash on Delivery)';
    case 'bkash':
      return 'বিকাশ (bKash)';
    case 'nagad':
      return 'নগদ (Nagad)';
  }
}

export function orderStatusLabelBn(status: OrderStatus): string {
  switch (status) {
    case 'Pending':
      return 'অপেক্ষমাণ (Pending)';
    case 'Confirmed':
      return 'নিশ্চিত (Confirmed)';
    case 'Shipped':
      return 'পাঠানো হয়েছে (Shipped)';
    case 'Delivered':
      return 'ডেলিভারি সম্পন্ন (Delivered)';
    case 'Cancelled':
      return 'বাতিল (Cancelled)';
  }
}

export function orderStatusClass(status: OrderStatus): string {
  switch (status) {
    case 'Pending':
      return 'bg-amber-50 text-amber-800 border border-amber-200';
    case 'Confirmed':
      return 'bg-blue-50 text-blue-800 border border-blue-200';
    case 'Shipped':
      return 'bg-indigo-50 text-indigo-800 border border-indigo-200';
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200';
    case 'Cancelled':
      return 'bg-rose-50 text-rose-800 border border-rose-200';
  }
}

export function safeId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || `item-${Date.now()}`;
}

export function formatOrderDate(value: unknown): string {
  if (!value) return '—';
  try {
    if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
      return (value as { toDate: () => Date }).toDate().toLocaleDateString('bn-BD', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
    const d = new Date(String(value));
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('bn-BD', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
  } catch {
    return '—';
  }
  return '—';
}
