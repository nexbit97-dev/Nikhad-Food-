import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  CheckCircle2,
  Copy,
  Database,
  FileText,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  MessageCircle,
  MessageSquare,
  Package,
  Palette,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Shield,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { SafeImage } from '../components/SafeImage';
import { useStore } from '../contexts/StoreContext';
import { IMAGE_OPTIONS, STORE_IMAGES } from '../data/placeholderCatalog';
import {
  buildWhatsAppUrl,
  formatBdt,
  formatOrderDate,
  getDiscountPercent,
  orderStatusClass,
  orderStatusLabelBn,
  safeId,
} from '../lib/format';
import {
  deleteBannerDoc,
  deleteCategoryDoc,
  deleteComboDoc,
  deleteCouponDoc,
  deleteOrderAdmin,
  deleteProductDoc,
  deleteReviewDoc,
  fetchAllCouponsForAdmin,
  fetchAllCustomersForAdmin,
  fetchAllOrdersForAdmin,
  saveBannerDoc,
  saveCategoryDoc,
  saveComboDoc,
  saveCouponDoc,
  saveInfoPageDoc,
  saveProductDoc,
  saveStoreSettings,
  seedStarterCatalogToFirestore,
  updateOrderStatusAdmin,
} from '../lib/storeService';
import {
  Banner,
  Category,
  Combo,
  Coupon,
  InfoPageDoc,
  Order,
  OrderStatus,
  Product,
  ProductBadge,
  ProductVariant,
  StoreSettings,
  UserProfile,
} from '../types';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'categories'
  | 'banners'
  | 'combos'
  | 'coupons'
  | 'reviews'
  | 'home-layout'
  | 'pages'
  | 'settings'
  | 'customers';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Shipped',
  'Delivered',
  'Cancelled',
];

const INFO_PAGE_OPTIONS: { slug: InfoPageDoc['slug']; label: string }[] = [
  { slug: 'about', label: 'আমাদের সম্পর্কে (About)' },
  { slug: 'contact', label: 'যোগাযোগ (Contact)' },
  { slug: 'faq', label: 'জিজ্ঞাসা (FAQ)' },
  { slug: 'how-to-order', label: 'অর্ডার করার নিয়ম (How to Order)' },
  { slug: 'shipping', label: 'ডেলিভারি নীতিমালা (Shipping)' },
  { slug: 'refund', label: 'রিফান্ড নীতিমালা (Refund)' },
  { slug: 'exchange', label: 'এক্সচেঞ্জ নীতিমালা (Exchange)' },
  { slug: 'privacy', label: 'গোপনীয়তা নীতি (Privacy)' },
  { slug: 'terms', label: 'শর্তাবলী (Terms)' },
];

const HOME_SECTION_FIELDS: {
  toggleKey: keyof StoreSettings;
  titleKey?: keyof StoreSettings;
  label: string;
  defaultTitle?: string;
}[] = [
  { toggleKey: 'showHero', label: 'হিরো ব্যানার স্লাইডার (Hero Slider)' },
  {
    toggleKey: 'showCategories',
    titleKey: 'categoriesTitle',
    label: 'জনপ্রিয় ক্যাটাগরি (Featured Categories)',
    defaultTitle: 'জনপ্রিয় ক্যাটাগরি',
  },
  {
    toggleKey: 'showTopSelling',
    titleKey: 'topSellingTitle',
    label: 'সর্বাধিক বিক্রিত পণ্য (Top Selling)',
    defaultTitle: 'সর্বাধিক বিক্রিত পণ্য',
  },
  {
    toggleKey: 'showHoney',
    titleKey: 'honeyTitle',
    label: 'প্রাকৃতিক মধু ক্যারোসেল (Natural Honey)',
    defaultTitle: 'খাঁটি প্রাকৃতিক মধু',
  },
  {
    toggleKey: 'showCombos',
    titleKey: 'combosTitle',
    label: 'এক্সক্লুসিভ কম্বো ডিলস (Combo Deals)',
    defaultTitle: 'এক্সক্লুসিভ কম্বো ডিলস',
  },
  {
    toggleKey: 'showDates',
    titleKey: 'datesTitle',
    label: 'প্রিমিয়াম খেজুর ক্যারোসেল (Premium Dates)',
    defaultTitle: 'প্রিমিয়াম খেজুর সংগ্রহ',
  },
  { toggleKey: 'showWidePromo', label: 'প্রমোশনাল ওয়াইড ব্যানার (Wide Promo)' },
  {
    toggleKey: 'showCooking',
    titleKey: 'cookingTitle',
    label: 'রান্নার প্রয়োজনীয় উপাদান (Cooking Essentials)',
    defaultTitle: 'রান্নার প্রয়োজনীয় উপাদান',
  },
  {
    toggleKey: 'showJustForYou',
    titleKey: 'justForYouTitle',
    label: 'আপনার জন্য বাছাইকৃত (Just For You)',
    defaultTitle: 'আপনার জন্য বাছাইকৃত',
  },
  {
    toggleKey: 'showReviews',
    titleKey: 'reviewsTitle',
    label: 'গ্রাহকদের মতামত (Reviews — শুধু আসল রিভিউ থাকলে দেখাবে)',
    defaultTitle: 'গ্রাহকদের মতামত',
  },
];

function compressImageToDataUrl(
  file: File,
  maxDim = 640,
  maxChars = 150000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('বৈধ ছবি নির্বাচন করুন'));
      img.onload = () => {
        let targetW = img.width;
        let targetH = img.height;
        const largest = Math.max(targetW, targetH);
        if (largest > maxDim) {
          const ratio = maxDim / largest;
          targetW = Math.max(1, Math.round(targetW * ratio));
          targetH = Math.max(1, Math.round(targetH * ratio));
        }
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ছবি প্রসেস করা যায়নি'));
          return;
        }
        const tryEncode = (w: number, h: number, q: number) => {
          canvas.width = w;
          canvas.height = h;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL('image/jpeg', q);
        };
        let result = tryEncode(targetW, targetH, 0.78);
        const qualities = [0.68, 0.56, 0.45];
        for (const q of qualities) {
          if (result.length <= maxChars) break;
          result = tryEncode(targetW, targetH, q);
        }
        if (result.length > maxChars) {
          const smallerW = Math.max(1, Math.round(targetW * 0.72));
          const smallerH = Math.max(1, Math.round(targetH * 0.72));
          result = tryEncode(smallerW, smallerH, 0.58);
        }
        resolve(result);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface ImagePickerFieldProps {
  label?: string;
  value: string;
  onChange: (nextUrl: string) => void;
  placeholder?: string;
  allowEmpty?: boolean;
  maxDim?: number;
  maxChars?: number;
  onError?: (msg: string) => void;
}

function ImagePickerField({
  label,
  value,
  onChange,
  placeholder = 'অথবা ছবির URL পেস্ট করুন (https://...)',
  allowEmpty = false,
  maxDim = 640,
  maxChars = 150000,
  onError,
}: ImagePickerFieldProps) {
  const isPreset = IMAGE_OPTIONS.some((opt) => opt.value === value);
  const isDataUrl = value.startsWith('data:');
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onError?.('অনুগ্রহ করে একটি ছবির ফাইল বেছে নিন');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, maxDim, maxChars);
      if (dataUrl.length > maxChars) {
        onError?.('ছবিটি অনেক বড়, অন্য একটি ছোট ছবি চেষ্টা করুন');
        return;
      }
      onChange(dataUrl);
    } catch {
      onError?.('ছবিটি প্রসেস করা যায়নি');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold text-slate-600">{label}</label>}
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
        <div className="w-12 h-12 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
          {value ? (
            <SafeImage src={value} alt="Preview" className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className="w-4 h-4 text-slate-300" />
          )}
        </div>
        <label className="h-10 px-3 rounded-xl border border-brand/30 bg-[#EFF6F1] text-brand text-xs font-semibold hover:bg-brand/10 flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
          <Upload className="w-3.5 h-3.5" />
          <span>{uploading ? 'লোড হচ্ছে...' : 'ছবি আপলোড'}</span>
          <input
            type="file"
            accept="image/*"
            disabled={uploading}
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
        </label>
        <select
          value={isPreset ? value : ''}
          onChange={(e) => {
            if (e.target.value || allowEmpty) onChange(e.target.value);
          }}
          className="h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:w-40 shrink-0"
        >
          <option value="">{allowEmpty ? 'ডিফল্ট / খালি' : 'রেডি ছবি বাছুন'}</option>
          {IMAGE_OPTIONS.map((img) => (
            <option key={img.value} value={img.value}>
              {img.label}
            </option>
          ))}
        </select>
        <input
          value={isDataUrl ? '' : value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={isDataUrl ? 'আপলোড করা ছবি সংরক্ষিত আছে' : placeholder}
          className="flex-1 h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
        />
      </div>
    </div>
  );
}

interface ConfirmDeleteButtonProps {
  confirmKey: string;
  activeKey: string | null;
  onRequest: (key: string | null) => void;
  onConfirm: () => Promise<void>;
  label?: string;
  iconOnly?: boolean;
}

function ConfirmDeleteButton({
  confirmKey,
  activeKey,
  onRequest,
  onConfirm,
  label = 'মুছুন',
  iconOnly = false,
}: ConfirmDeleteButtonProps) {
  const [busy, setBusy] = useState(false);

  if (activeKey === confirmKey) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm();
            } finally {
              setBusy(false);
              onRequest(null);
            }
          }}
          className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 disabled:opacity-50"
        >
          {busy ? '...' : 'নিশ্চিত'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onRequest(null)}
          className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 text-[11px] font-medium"
        >
          না
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onRequest(confirmKey)}
      title={label}
      className={
        iconOnly
          ? 'p-1.5 text-slate-400 hover:text-rose-600 transition-colors'
          : 'text-xs font-semibold text-rose-600 hover:underline'
      }
    >
      {iconOnly ? <Trash2 className="w-4 h-4" /> : label}
    </button>
  );
}

export function AdminPage() {
  const {
    user,
    authReady,
    isAdmin,
    signInGoogle,
    categories,
    products,
    banners,
    combos,
    reviews,
    infoPages,
    settings,
    isFromFirestore,
    refreshCatalog,
    showToast,
  } = useStore();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [orders, setOrders] = useState<Order[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [orderFilter, setOrderFilter] = useState<OrderStatus | 'All'>('All');
  const [orderSearch, setOrderSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState('all');
  const [seeding, setSeeding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Forms state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [editingBanner, setEditingBanner] = useState<Banner | null>(null);
  const [editingCombo, setEditingCombo] = useState<Combo | null>(null);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(settings);
  const [selectedPageSlug, setSelectedPageSlug] = useState<InfoPageDoc['slug']>('about');
  const [pageForm, setPageForm] = useState<InfoPageDoc>(infoPages.about);
  const [phoneBridge, setPhoneBridge] = useState<{
    configured: boolean;
    phoneNumberConfigured: boolean;
    webhookUrl: string;
  } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  useEffect(() => {
    if (!isAdmin || tab !== 'settings') return;
    let active = true;
    fetch('/api/twilio/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.webhookUrl === 'string') {
          setPhoneBridge({
            configured: Boolean(data.configured),
            phoneNumberConfigured: Boolean(data.phoneNumberConfigured),
            webhookUrl: data.webhookUrl,
          });
        }
      })
      .catch(() => {
        // Ignore if status check is unavailable
      });
    return () => {
      active = false;
    };
  }, [isAdmin, tab]);

  useEffect(() => {
    setPageForm(infoPages[selectedPageSlug]);
  }, [infoPages, selectedPageSlug]);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [ordList, cpnList, custList] = await Promise.all([
        fetchAllOrdersForAdmin(),
        fetchAllCouponsForAdmin(),
        fetchAllCustomersForAdmin(),
      ]);
      setOrders(ordList);
      setCoupons(cpnList);
      setCustomers(custList);
    } catch (err) {
      console.warn('Admin load warning:', err);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter !== 'All' && o.status !== orderFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q)
      );
    });
  }, [orders, orderFilter, orderSearch]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productCatFilter !== 'all' && p.categorySlug !== productCatFilter) return false;
      if (!q) return true;
      return (
        p.nameBn.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q)
      );
    });
  }, [products, productCatFilter, productSearch]);

  const revenue = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'Cancelled')
        .reduce((sum, o) => sum + (o.total || 0), 0),
    [orders]
  );

  const pendingCount = useMemo(
    () => orders.filter((o) => o.status === 'Pending').length,
    [orders]
  );

  const customerSummaries = useMemo(() => {
    const map = new Map<
      string,
      { name: string; phone: string; email: string; orders: number; spent: number; type: string }
    >();
    for (const u of customers) {
      map.set(u.uid, {
        name: u.displayName,
        phone: u.phone || '—',
        email: u.email,
        orders: 0,
        spent: 0,
        type: 'Registered',
      });
    }
    for (const o of orders) {
      const key = o.userId || `guest-${o.phone}`;
      const existing = map.get(key);
      if (existing) {
        existing.orders += 1;
        if (o.status !== 'Cancelled') existing.spent += o.total;
        if (existing.phone === '—') existing.phone = o.phone;
      } else {
        map.set(key, {
          name: o.customerName,
          phone: o.phone,
          email: 'Guest',
          orders: 1,
          spent: o.status !== 'Cancelled' ? o.total : 0,
          type: 'Guest',
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.spent - a.spent);
  }, [customers, orders]);

  if (!authReady) {
    return <div className="p-16 text-center text-sm text-slate-500">লোড হচ্ছে...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center">
          <Shield className="w-10 h-10 text-brand mx-auto mb-3" />
          <h1 className="text-xl font-bold text-slate-900">Admin Panel</h1>
          <p className="text-sm text-slate-500 mt-2 mb-6">
            প্রবেশ করতে অনুমোদিত অ্যাডমিন Google অ্যাকাউন্ট দিয়ে সাইন ইন করুন।
          </p>
          <button
            type="button"
            onClick={() => void signInGoogle()}
            className="w-full h-11 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50 flex items-center justify-center gap-2.5 shadow-xs"
          >
            <svg viewBox="0 0 24 24" className="w-4.5 h-4.5 shrink-0" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Google দিয়ে সাইন ইন করুন</span>
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-rose-200 rounded-3xl p-8 text-center">
          <Shield className="w-10 h-10 text-rose-600 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-slate-900">অ্যাডমিন অ্যাক্সেস নেই</h1>
          <p className="text-sm text-slate-600 mt-2">
            বর্তমান অ্যাকাউন্ট ({user.email}) অনুমোদিত অ্যাডমিন নয়।
          </p>
        </div>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<void>, successMsg: string, errorMsg: string) => {
    setSaving(true);
    try {
      await fn();
      showToast(successMsg);
    } catch (err) {
      console.error(err);
      showToast(errorMsg);
    } finally {
      setSaving(false);
    }
  };

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      await seedStarterCatalogToFirestore();
      await refreshCatalog();
      await loadAdminData();
      showToast('স্টার্টার ডেটা ও সব পেজ Firestore-এ সংরক্ষিত হয়েছে!');
    } catch (err) {
      console.error(err);
      showToast('ডেটা সেভ করতে সমস্যা হয়েছে।');
    } finally {
      setSeeding(false);
    }
  };

  const tabs: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'ওভারভিউ', icon: LayoutGrid },
    { id: 'orders', label: 'অর্ডার', icon: ShoppingBag },
    { id: 'products', label: 'পণ্য ও স্টক', icon: Package },
    { id: 'categories', label: 'ক্যাটাগরি', icon: Layers },
    { id: 'banners', label: 'ব্যানার', icon: ImageIcon },
    { id: 'combos', label: 'কম্বো', icon: Boxes },
    { id: 'coupons', label: 'কুপন', icon: Tag },
    { id: 'reviews', label: 'রিভিউ', icon: MessageSquare },
    { id: 'home-layout', label: 'হোম লেআউট', icon: LayoutTemplate },
    { id: 'pages', label: 'পেজসমূহ', icon: FileText },
    { id: 'settings', label: 'ব্র্যান্ড ও সেটিংস', icon: Palette },
    { id: 'customers', label: 'গ্রাহক', icon: Users },
  ];

  const startNewProduct = (): Product => ({
    id: `prod-${Date.now()}`,
    nameBn: '',
    nameEn: '',
    slug: '',
    categorySlug: categories[0]?.slug || 'honey',
    subcategory: '',
    description: '',
    price: 500,
    oldPrice: 0,
    stock: 20,
    badge: 'none',
    images: [STORE_IMAGES.honey],
    variants: [{ id: 'v1', label: '৫০০ গ্রাম', price: 500, oldPrice: 0, stock: 20 }],
    isTopSelling: false,
    isCookingEssential: false,
    isJustForYou: true,
    isOffer: false,
    isPlaceholder: false,
  });

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (!editingProduct.nameBn.trim() || !editingProduct.nameEn.trim()) {
      showToast('বাংলা ও ইংরেজি নাম দিন');
      return;
    }
    const cleanImages = editingProduct.images.map((u) => u.trim()).filter(Boolean).slice(0, 8);
    if (cleanImages.length === 0) {
      showToast('অন্তত ১টি পণ্যের ছবি দিন');
      return;
    }
    const totalImageBytes = cleanImages.reduce((sum, u) => sum + u.length, 0);
    if (totalImageBytes > 750000) {
      showToast('সব ছবির মোট সাইজ অনেক বড়—কয়েকটি ছবি কমিয়ে আবার চেষ্টা করুন');
      return;
    }
    await runAction(
      async () => {
        await saveProductDoc({
          ...editingProduct,
          slug: safeId(editingProduct.slug || editingProduct.nameEn),
          images: cleanImages,
        });
        setEditingProduct(null);
        await refreshCatalog();
      },
      'পণ্য সংরক্ষিত হয়েছে',
      'পণ্য সংরক্ষণ করতে সমস্যা হয়েছে'
    );
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    const slug = safeId(editingCategory.slug || editingCategory.nameEn);
    if (!slug) {
      showToast('বৈধ ক্যাটাগরি slug দিন (ইংরেজি অক্ষর ও হাইফেন)');
      return;
    }
    await runAction(
      async () => {
        await saveCategoryDoc({ ...editingCategory, slug });
        setEditingCategory(null);
        await refreshCatalog();
      },
      'ক্যাটাগরি সংরক্ষিত হয়েছে',
      'ক্যাটাগরি সংরক্ষণ করতে সমস্যা হয়েছে'
    );
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBanner) return;
    if (!editingBanner.image.trim()) {
      showToast('ব্যানারের ছবি দিন');
      return;
    }
    await runAction(
      async () => {
        await saveBannerDoc(editingBanner);
        setEditingBanner(null);
        await refreshCatalog();
      },
      'ব্যানার সংরক্ষিত হয়েছে',
      'ব্যানার সংরক্ষণ করতে সমস্যা হয়েছে'
    );
  };

  const handleSaveCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCombo) return;
    if (!editingCombo.image.trim()) {
      showToast('কম্বোর ছবি দিন');
      return;
    }
    await runAction(
      async () => {
        await saveComboDoc(editingCombo);
        setEditingCombo(null);
        await refreshCatalog();
      },
      'কম্বো সংরক্ষিত হয়েছে',
      'কম্বো সংরক্ষণ করতে সমস্যা হয়েছে'
    );
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCoupon) return;
    const code = editingCoupon.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 2) {
      showToast('কুপন কোড কমপক্ষে ২ অক্ষরের হতে হবে');
      return;
    }
    await runAction(
      async () => {
        await saveCouponDoc({ ...editingCoupon, code });
        setEditingCoupon(null);
        await loadAdminData();
      },
      editingCoupon.id ? 'কুপন আপডেট হয়েছে' : 'নতুন কুপন তৈরি হয়েছে',
      'কুপন সংরক্ষণ করতে সমস্যা হয়েছে'
    );
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(
      async () => {
        await saveStoreSettings(settingsForm);
        await refreshCatalog();
      },
      'সেটিংস সংরক্ষিত হয়েছে',
      'সেটিংস সংরক্ষণ করতে সমস্যা হয়েছে'
    );
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageForm.titleBn.trim()) {
      showToast('পেজের শিরোনাম দিন');
      return;
    }
    await runAction(
      async () => {
        await saveInfoPageDoc({
          ...pageForm,
          slug: selectedPageSlug,
          sections: pageForm.sections.filter((s) => s.heading.trim() || s.body.trim()),
        });
        await refreshCatalog();
      },
      'পেজের তথ্য সংরক্ষিত হয়েছে',
      'পেজ সংরক্ষণ করতে সমস্যা হয়েছে'
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-6 lg:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Admin Panel</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {settings.brandName || 'নিখাঁদ ফুড'} — পণ্য, অর্ডার, ব্র্যান্ড, হোম লেআউট ও সব পেজ এডিট করুন
          </p>
        </div>

        <button
          type="button"
          disabled={seeding}
          onClick={() => void handleSeedCatalog()}
          className="h-10 px-4 rounded-xl border border-brand text-brand text-xs font-semibold hover:bg-[#EFF6F1] flex items-center gap-2 disabled:opacity-50"
        >
          <Database className="w-4 h-4" />
          {seeding
            ? 'সংরক্ষণ হচ্ছে...'
            : isFromFirestore
            ? 'স্টার্টার ডেটা রিসেট/সিঙ্ক করুন'
            : 'Firestore-এ স্টার্টার ডেটা সেভ করুন'}
        </button>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-3 mb-6 border-b border-slate-200">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setConfirmDeleteKey(null);
              }}
              className={`h-10 px-3.5 rounded-xl text-sm font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors shrink-0 ${
                active
                  ? 'bg-brand text-white'
                  : 'bg-[#F4F7F4] text-slate-700 hover:bg-[#E5EEE7]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              {t.id === 'orders' && pendingCount > 0 && (
                <span className="ml-0.5 min-w-[20px] h-5 px-1.5 rounded-full bg-accent text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">মোট পণ্য</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{products.length}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">মোট অর্ডার</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{orders.length}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOrderFilter('Pending');
                setTab('orders');
              }}
              className="bg-white border border-slate-200 hover:border-accent rounded-2xl p-5 text-left transition-colors"
            >
              <p className="text-xs font-medium text-slate-500">Pending অর্ডার</p>
              <p className="text-2xl font-bold text-accent-dark mt-1 tabular-nums">{pendingCount}</p>
            </button>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">মোট বিক্রয় (বাতিল বাদে)</p>
              <p className="text-2xl font-bold text-brand mt-1 tabular-nums">{formatBdt(revenue)}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">ক্যাটাগরি</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{categories.length}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">কম্বো প্যাক</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{combos.length}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">কুপন কোড</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{coupons.length}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">গ্রাহক রিভিউ</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{reviews.length}</p>
            </div>
          </div>

          {!isFromFirestore && (
            <div className="bg-[#FFF4E8] border border-accent/40 rounded-2xl p-5 text-sm text-slate-800">
              বর্তমানে প্রাথমিক স্টার্টার ক্যাটালগ লোকালি দেখানো হচ্ছে। উপরের{' '}
              <strong>“Firestore-এ স্টার্টার ডেটা সেভ করুন”</strong> বাটনে ক্লিক করে সব পণ্য, ক্যাটাগরি, ব্যানার, কম্বো, কুপন, পেজ ও ডেলিভারি চার্জ ডাটাবেসে সংরক্ষণ করুন।
            </div>
          )}

          <div className="bg-[#F8FAF8] border border-slate-200 rounded-2xl p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-3">দ্রুত এডিট করুন</h2>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['products', 'নতুন পণ্য যোগ'],
                  ['banners', 'ব্যানার পরিবর্তন'],
                  ['home-layout', 'হোম পেজ সেকশন ও শিরোনাম'],
                  ['pages', 'নীতিমালা ও তথ্য পেজ'],
                  ['settings', 'লোগো, নাম, রঙ ও যোগাযোগ'],
                ] as [AdminTab, string][]
              ).map(([target, text]) => (
                <button
                  key={target}
                  type="button"
                  onClick={() => setTab(target)}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-brand hover:text-brand"
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ORDERS */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(['All', ...ORDER_STATUSES] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    orderFilter === st
                      ? 'bg-brand text-white'
                      : 'bg-[#F4F7F4] text-slate-700 hover:bg-[#E5EEE7]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="অর্ডার নম্বর, নাম বা মোবাইল খুঁজুন"
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs"
              />
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              কোনো অর্ডার পাওয়া যায়নি।
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-bold text-slate-900 tabular-nums">
                        {ord.orderNumber}{' '}
                        <span className="text-xs font-normal text-slate-500 ml-2">
                          {formatOrderDate(ord.createdAt)}
                        </span>
                      </p>
                      <p className="text-sm text-slate-700 mt-0.5 flex flex-wrap items-center gap-2">
                        <span>
                          <strong>{ord.customerName}</strong> ·{' '}
                          <span className="tabular-nums">{ord.phone}</span>
                        </span>
                        <a
                          href={`tel:${ord.phone.replace(/[^0-9+]/g, '')}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EFF6F1] text-brand text-[11px] font-semibold hover:bg-[#DCEBE0]"
                        >
                          <Phone className="w-3 h-3" />
                          কল
                        </a>
                        <a
                          href={buildWhatsAppUrl(
                            ord.phone,
                            `আসসালামু আলাইকুম ${ord.customerName}, ${settings.brandName || 'নিখাঁদ ফুড'} থেকে বলছি। আপনার অর্ডার ${ord.orderNumber} (মোট ${formatBdt(ord.total)}) সম্পর্কে যোগাযোগ করছি।`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#25D366]/15 text-[#128C7E] text-[11px] font-semibold hover:bg-[#25D366]/25"
                        >
                          <MessageCircle className="w-3 h-3" />
                          WhatsApp
                        </a>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {ord.address} ({ord.deliveryArea === 'inside_dhaka' ? 'ঢাকার ভেতরে' : 'ঢাকার বাইরে'})
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${orderStatusClass(
                          ord.status
                        )}`}
                      >
                        {orderStatusLabelBn(ord.status)}
                      </span>
                      {ord.status === 'Pending' && (
                        <>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void runAction(
                                async () => {
                                  await updateOrderStatusAdmin(ord, 'Confirmed');
                                  await loadAdminData();
                                },
                                `${ord.orderNumber} কনফার্ম করা হয়েছে`,
                                'অর্ডার কনফার্ম করা যায়নি'
                              )
                            }
                            className="h-9 px-3 rounded-lg bg-brand text-white text-xs font-semibold hover:bg-brand-dark inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            কনফার্ম করুন
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void runAction(
                                async () => {
                                  await updateOrderStatusAdmin(ord, 'Cancelled');
                                  await loadAdminData();
                                },
                                `${ord.orderNumber} বাতিল করা হয়েছে`,
                                'অর্ডার বাতিল করা যায়নি'
                              )
                            }
                            className="h-9 px-3 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold hover:bg-rose-100 inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            বাতিল
                          </button>
                        </>
                      )}
                      <select
                        value={ord.status}
                        onChange={async (e) => {
                          const next = e.target.value as OrderStatus;
                          await runAction(
                            async () => {
                              await updateOrderStatusAdmin(ord, next);
                              await loadAdminData();
                            },
                            `${ord.orderNumber} → ${orderStatusLabelBn(next)}`,
                            'অর্ডার স্ট্যাটাস আপডেট করা যায়নি'
                          );
                        }}
                        className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-medium bg-white"
                      >
                        {ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {orderStatusLabelBn(s)} ({s})
                          </option>
                        ))}
                      </select>
                      <ConfirmDeleteButton
                        confirmKey={`ord-${ord.id}`}
                        activeKey={confirmDeleteKey}
                        onRequest={setConfirmDeleteKey}
                        iconOnly
                        label="অর্ডার মুছুন"
                        onConfirm={async () => {
                          await runAction(
                            async () => {
                              await deleteOrderAdmin(ord);
                              await loadAdminData();
                            },
                            `${ord.orderNumber} মুছে ফেলা হয়েছে`,
                            'অর্ডার মুছতে সমস্যা হয়েছে'
                          );
                        }}
                      />
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 bg-[#F8FAF8] rounded-xl p-3 space-y-1">
                    {ord.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>
                          {it.nameBn} ({it.variantLabel}) × {it.quantity}
                        </span>
                        <span className="tabular-nums font-medium">
                          {formatBdt(it.price * it.quantity)}
                        </span>
                      </div>
                    ))}
                    <div className="pt-1.5 border-t border-slate-200 flex flex-wrap justify-between gap-2 font-semibold text-slate-900">
                      <span>
                        Payment: {ord.paymentMethod.toUpperCase()}
                        {ord.paymentPhone ? ` (${ord.paymentPhone})` : ''}
                        {ord.transactionId ? ` · Trx: ${ord.transactionId}` : ''}
                        {ord.couponCode ? ` · Coupon: ${ord.couponCode}` : ''}
                      </span>
                      <span className="tabular-nums text-brand">
                        মোট: {formatBdt(ord.total)} (ডেলিভারি {formatBdt(ord.deliveryCharge)})
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PRODUCTS */}
      {tab === 'products' && (
        <div className="space-y-5">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <h2 className="text-lg font-bold text-slate-900">পণ্য তালিকা ({filteredProducts.length})</h2>
            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="পণ্য খুঁজুন..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <select
                value={productCatFilter}
                onChange={(e) => setProductCatFilter(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
              >
                <option value="all">সব ক্যাটাগরি</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.nameBn}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setEditingProduct(startNewProduct())}
                className="h-10 px-4 rounded-xl bg-brand text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" />
                নতুন পণ্য
              </button>
            </div>
          </div>

          {editingProduct && (
            <form
              onSubmit={handleSaveProduct}
              className="bg-[#F8FAF8] border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <h3 className="text-base font-bold text-slate-900">পণ্য যোগ / সম্পাদনা</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <input
                  required
                  placeholder="পণ্যের নাম (Bangla)"
                  value={editingProduct.nameBn}
                  onChange={(e) => setEditingProduct({ ...editingProduct, nameBn: e.target.value })}
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <input
                  required
                  placeholder="Product Name (English)"
                  value={editingProduct.nameEn}
                  onChange={(e) => setEditingProduct({ ...editingProduct, nameEn: e.target.value })}
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <input
                  placeholder="Slug (ফাঁকা রাখলে নাম থেকে হবে)"
                  value={editingProduct.slug}
                  onChange={(e) => setEditingProduct({ ...editingProduct, slug: e.target.value })}
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <select
                  value={editingProduct.categorySlug}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, categorySlug: e.target.value })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.nameBn}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Subcategory (e.g. Sundarban, Ajwa)"
                  value={editingProduct.subcategory}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, subcategory: e.target.value })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <select
                  value={editingProduct.badge}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, badge: e.target.value as ProductBadge })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  <option value="none">No Badge</option>
                  <option value="Best Selling">Best Selling</option>
                  <option value="New">New</option>
                  <option value="Pre-order">Pre-order</option>
                </select>
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Price (৳)"
                  value={editingProduct.price}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, price: Number(e.target.value) })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Old Price (৳)"
                  value={editingProduct.oldPrice || 0}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, oldPrice: Number(e.target.value) })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Stock"
                  value={editingProduct.stock}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                />
              </div>

              <textarea
                rows={3}
                placeholder="পণ্যের বিস্তারিত বিবরণ"
                value={editingProduct.description}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, description: e.target.value })
                }
                className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm"
              />

              {/* Multi-image Gallery Editor */}
              <div className="space-y-2.5 bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    পণ্যের ছবির গ্যালারি ({editingProduct.images.length}/8)
                  </span>
                  {editingProduct.images.length < 8 && (
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="text-xs font-semibold text-white bg-brand hover:bg-brand-dark px-3 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>ফোন/কম্পিউটার থেকে ছবি যোগ করুন</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={async (e) => {
                            const files = Array.from(e.target.files || []);
                            e.target.value = '';
                            if (files.length === 0) return;
                            const remaining = 8 - editingProduct.images.length;
                            const selected = files.slice(0, remaining);
                            const uploaded: string[] = [];
                            for (const file of selected) {
                              if (!file.type.startsWith('image/')) continue;
                              try {
                                const dataUrl = await compressImageToDataUrl(file, 640, 140000);
                                if (dataUrl.length <= 150000) {
                                  uploaded.push(dataUrl);
                                }
                              } catch {
                                showToast('একটি ছবি প্রসেস করা যায়নি');
                              }
                            }
                            if (uploaded.length > 0) {
                              setEditingProduct((prev) =>
                                prev
                                  ? { ...prev, images: [...prev.images, ...uploaded].slice(0, 8) }
                                  : prev
                              );
                              showToast(`${uploaded.length}টি নতুন ছবি গ্যালারিতে যোগ হয়েছে`);
                            }
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct({
                            ...editingProduct,
                            images: [...editingProduct.images, STORE_IMAGES.honey],
                          })
                        }
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        + আরও স্লট
                      </button>
                    </div>
                  )}
                </div>
                {editingProduct.images.map((imgUrl, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="flex-1">
                      <ImagePickerField
                        value={imgUrl}
                        onError={showToast}
                        onChange={(nextUrl) => {
                          const copy = [...editingProduct.images];
                          copy[idx] = nextUrl;
                          setEditingProduct({ ...editingProduct, images: copy });
                        }}
                      />
                    </div>
                    {editingProduct.images.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct({
                            ...editingProduct,
                            images: editingProduct.images.filter((_, i) => i !== idx),
                          })
                        }
                        className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg shrink-0"
                        title="ছবি সরান"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Variants Editor */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">ওজন / ভ্যারিয়েন্ট</span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextVar: ProductVariant = {
                        id: `v-${Date.now()}`,
                        label: '১ কেজি',
                        price: editingProduct.price,
                        oldPrice: editingProduct.oldPrice || 0,
                        stock: 15,
                      };
                      setEditingProduct({
                        ...editingProduct,
                        variants: [...editingProduct.variants, nextVar],
                      });
                    }}
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    + ভ্যারিয়েন্ট যোগ করুন
                  </button>
                </div>
                {editingProduct.variants.map((v, i) => (
                  <div key={v.id} className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                    <input
                      value={v.label}
                      onChange={(e) => {
                        const copy = [...editingProduct.variants];
                        copy[i] = { ...v, label: e.target.value };
                        setEditingProduct({ ...editingProduct, variants: copy });
                      }}
                      placeholder="Label"
                      className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="number"
                      value={v.price}
                      onChange={(e) => {
                        const copy = [...editingProduct.variants];
                        copy[i] = { ...v, price: Number(e.target.value) };
                        setEditingProduct({ ...editingProduct, variants: copy });
                      }}
                      placeholder="Price"
                      className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs tabular-nums"
                    />
                    <input
                      type="number"
                      value={v.oldPrice || 0}
                      onChange={(e) => {
                        const copy = [...editingProduct.variants];
                        copy[i] = { ...v, oldPrice: Number(e.target.value) };
                        setEditingProduct({ ...editingProduct, variants: copy });
                      }}
                      placeholder="Old"
                      className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs tabular-nums"
                    />
                    <input
                      type="number"
                      value={v.stock}
                      onChange={(e) => {
                        const copy = [...editingProduct.variants];
                        copy[i] = { ...v, stock: Number(e.target.value) };
                        setEditingProduct({ ...editingProduct, variants: copy });
                      }}
                      placeholder="Stock"
                      className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProduct({
                          ...editingProduct,
                          variants: editingProduct.variants.filter((_, idx) => idx !== i),
                        });
                      }}
                      className="text-xs text-rose-600 hover:underline col-span-4 sm:col-span-1 text-left sm:text-center"
                    >
                      মুছুন
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-700">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.isTopSelling)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, isTopSelling: e.target.checked })
                    }
                  />
                  Top Selling
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.isCookingEssential)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, isCookingEssential: e.target.checked })
                    }
                  />
                  Cooking Essential
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.isJustForYou)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, isJustForYou: e.target.checked })
                    }
                  />
                  Just For You
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.isOffer)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, isOffer: e.target.checked })
                    }
                  />
                  Offer Zone
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.isPlaceholder)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, isPlaceholder: e.target.checked })
                    }
                  />
                  Placeholder ব্যাজ দেখান
                </label>
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-brand text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="h-10 px-5 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  বাতিল
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto border border-slate-200 rounded-2xl bg-white">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F8FAF8] text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-3">পণ্য</th>
                  <th className="p-3">ক্যাটাগরি</th>
                  <th className="p-3">মূল্য</th>
                  <th className="p-3">স্টক</th>
                  <th className="p-3">ভ্যারিয়েন্ট</th>
                  <th className="p-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      কোনো পণ্য পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => (
                    <tr key={p.id}>
                      <td className="p-3 font-medium text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-lg border border-slate-200 overflow-hidden shrink-0">
                            <SafeImage
                              src={p.images[0] || STORE_IMAGES.honey}
                              alt={p.nameBn}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{p.nameBn}</p>
                            <p className="text-[11px] text-slate-500">{p.nameEn}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-slate-600">{p.categorySlug}</td>
                      <td className="p-3 font-bold text-brand tabular-nums">
                        {formatBdt(p.price)}
                      </td>
                      <td className="p-3 tabular-nums">{p.stock}</td>
                      <td className="p-3 tabular-nums">{p.variants.length}</td>
                      <td className="p-3 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => setEditingProduct(p)}
                          className="text-xs font-semibold text-brand hover:underline"
                        >
                          সম্পাদনা
                        </button>
                        <ConfirmDeleteButton
                          confirmKey={`prod-${p.id}`}
                          activeKey={confirmDeleteKey}
                          onRequest={setConfirmDeleteKey}
                          onConfirm={async () => {
                            await runAction(
                              async () => {
                                await deleteProductDoc(p.id);
                                await refreshCatalog();
                              },
                              'পণ্য মুছে ফেলা হয়েছে',
                              'পণ্য মুছতে সমস্যা হয়েছে'
                            );
                          }}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CATEGORIES */}
      {tab === 'categories' && (
        <div className="space-y-5">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-slate-900">ক্যাটাগরি ({categories.length})</h2>
            <button
              type="button"
              onClick={() =>
                setEditingCategory({
                  id: `cat-${Date.now()}`,
                  nameBn: '',
                  nameEn: '',
                  slug: '',
                  image: STORE_IMAGES.heroSpread,
                  subcategories: [],
                  sortOrder: categories.length + 1,
                  featured: false,
                })
              }
              className="h-10 px-4 rounded-xl bg-brand text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              নতুন ক্যাটাগরি
            </button>
          </div>

          {editingCategory && (
            <form
              onSubmit={handleSaveCategory}
              className="bg-[#F8FAF8] border border-slate-200 rounded-2xl p-5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  placeholder="নাম (Bangla)"
                  value={editingCategory.nameBn}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, nameBn: e.target.value })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <input
                  required
                  placeholder="Name (English)"
                  value={editingCategory.nameEn}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, nameEn: e.target.value })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <input
                  required
                  placeholder="slug (e.g. honey)"
                  value={editingCategory.slug}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, slug: safeId(e.target.value) })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>
              <input
                placeholder="Subcategories (comma separated: Sundarban, Black Seed)"
                value={editingCategory.subcategories.join(', ')}
                onChange={(e) =>
                  setEditingCategory({
                    ...editingCategory,
                    subcategories: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
              />
              <ImagePickerField
                label="ক্যাটাগরি ছবি"
                value={editingCategory.image}
                onChange={(nextUrl) => setEditingCategory({ ...editingCategory, image: nextUrl })}
              />
              <div className="flex flex-wrap items-center gap-4">
                <label className="text-xs font-medium flex items-center gap-2">
                  <span>ক্রম (Sort Order):</span>
                  <input
                    type="number"
                    min={0}
                    value={editingCategory.sortOrder}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, sortOrder: Number(e.target.value) })
                    }
                    className="w-20 h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                  />
                </label>
                <label className="text-xs font-medium flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={editingCategory.featured}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, featured: e.target.checked })
                    }
                  />
                  Featured on Homepage
                </label>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-brand text-white text-sm font-semibold disabled:opacity-50"
                >
                  সংরক্ষণ
                </button>
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="h-10 px-5 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  বাতিল
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl border border-slate-200 overflow-hidden shrink-0">
                    <SafeImage
                      src={cat.image || STORE_IMAGES.heroSpread}
                      alt={cat.nameBn}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{cat.nameBn}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {cat.slug} {cat.subcategories.length > 0 ? `· ${cat.subcategories.join(', ')}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingCategory(cat)}
                    className="text-xs font-semibold text-brand"
                  >
                    সম্পাদনা
                  </button>
                  <ConfirmDeleteButton
                    confirmKey={`cat-${cat.id}`}
                    activeKey={confirmDeleteKey}
                    onRequest={setConfirmDeleteKey}
                    iconOnly
                    onConfirm={async () => {
                      await runAction(
                        async () => {
                          await deleteCategoryDoc(cat.id);
                          await refreshCatalog();
                        },
                        'ক্যাটাগরি মুছে ফেলা হয়েছে',
                        'ক্যাটাগরি মুছতে সমস্যা হয়েছে'
                      );
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BANNERS */}
      {tab === 'banners' && (
        <div className="space-y-5">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-slate-900">ব্যানার ({banners.length})</h2>
            <button
              type="button"
              onClick={() =>
                setEditingBanner({
                  id: `banner-${Date.now()}`,
                  slot: 'hero',
                  titleBn: '',
                  subtitleBn: '',
                  ctaLabel: 'এখনই কিনুন',
                  ctaLink: '/offers',
                  image: STORE_IMAGES.heroSpread,
                  sortOrder: banners.length + 1,
                  active: true,
                })
              }
              className="h-10 px-4 rounded-xl bg-brand text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              নতুন ব্যানার
            </button>
          </div>

          {editingBanner && (
            <form
              onSubmit={handleSaveBanner}
              className="bg-[#F8FAF8] border border-slate-200 rounded-2xl p-5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="শিরোনাম (Bangla)"
                  value={editingBanner.titleBn}
                  onChange={(e) => setEditingBanner({ ...editingBanner, titleBn: e.target.value })}
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <input
                  placeholder="সাবটাইটেল"
                  value={editingBanner.subtitleBn}
                  onChange={(e) =>
                    setEditingBanner({ ...editingBanner, subtitleBn: e.target.value })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <input
                  required
                  placeholder="Button Label"
                  value={editingBanner.ctaLabel}
                  onChange={(e) => setEditingBanner({ ...editingBanner, ctaLabel: e.target.value })}
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <input
                  required
                  placeholder="Link (e.g. /category/honey)"
                  value={editingBanner.ctaLink}
                  onChange={(e) => setEditingBanner({ ...editingBanner, ctaLink: e.target.value })}
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <select
                  value={editingBanner.slot}
                  onChange={(e) =>
                    setEditingBanner({ ...editingBanner, slot: e.target.value as Banner['slot'] })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  <option value="hero">Hero Slider</option>
                  <option value="wide_promo">Wide Promo Banner</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="ক্রম (Sort Order)"
                  value={editingBanner.sortOrder}
                  onChange={(e) =>
                    setEditingBanner({ ...editingBanner, sortOrder: Number(e.target.value) })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                />
              </div>
              <ImagePickerField
                label="ব্যানারের ছবি"
                value={editingBanner.image}
                maxDim={960}
                maxChars={240000}
                onError={showToast}
                onChange={(nextUrl) => setEditingBanner({ ...editingBanner, image: nextUrl })}
              />
              <label className="text-xs font-medium flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editingBanner.active}
                  onChange={(e) => setEditingBanner({ ...editingBanner, active: e.target.checked })}
                />
                সক্রিয় (Active)
              </label>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-brand text-white text-sm font-semibold disabled:opacity-50"
                >
                  সংরক্ষণ
                </button>
                <button
                  type="button"
                  onClick={() => setEditingBanner(null)}
                  className="h-10 px-5 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  বাতিল
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {banners.map((b) => (
              <div
                key={b.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-16 h-11 rounded-lg border border-slate-200 overflow-hidden shrink-0">
                    <SafeImage
                      src={b.image}
                      alt={b.titleBn}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{b.titleBn}</p>
                    <p className="text-xs text-slate-500">
                      {b.slot} · #{b.sortOrder} · {b.ctaLink} · {b.active ? 'Active' : 'Hidden'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingBanner(b)}
                    className="text-xs font-semibold text-brand"
                  >
                    সম্পাদনা
                  </button>
                  <ConfirmDeleteButton
                    confirmKey={`ban-${b.id}`}
                    activeKey={confirmDeleteKey}
                    onRequest={setConfirmDeleteKey}
                    iconOnly
                    onConfirm={async () => {
                      await runAction(
                        async () => {
                          await deleteBannerDoc(b.id);
                          await refreshCatalog();
                        },
                        'ব্যানার মুছে ফেলা হয়েছে',
                        'ব্যানার মুছতে সমস্যা হয়েছে'
                      );
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* COMBOS */}
      {tab === 'combos' && (
        <div className="space-y-5">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-slate-900">কম্বো প্যাক ({combos.length})</h2>
            <button
              type="button"
              onClick={() =>
                setEditingCombo({
                  id: `combo-${Date.now()}`,
                  titleBn: '',
                  titleEn: '',
                  description: '',
                  itemsSummary: '',
                  oldPrice: 2000,
                  price: 1650,
                  stock: 15,
                  image: STORE_IMAGES.heroSpread,
                  active: true,
                })
              }
              className="h-10 px-4 rounded-xl bg-brand text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              নতুন কম্বো
            </button>
          </div>

          {editingCombo && (
            <form
              onSubmit={handleSaveCombo}
              className="bg-[#F8FAF8] border border-slate-200 rounded-2xl p-5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="কম্বো শিরোনাম (Bangla)"
                  value={editingCombo.titleBn}
                  onChange={(e) => setEditingCombo({ ...editingCombo, titleBn: e.target.value })}
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <input
                  required
                  placeholder="Combo Title (English)"
                  value={editingCombo.titleEn}
                  onChange={(e) => setEditingCombo({ ...editingCombo, titleEn: e.target.value })}
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                />
                <input
                  required
                  placeholder="কম্বোতে যা থাকছে (Items summary)"
                  value={editingCombo.itemsSummary}
                  onChange={(e) =>
                    setEditingCombo({ ...editingCombo, itemsSummary: e.target.value })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm sm:col-span-2"
                />
                <textarea
                  rows={2}
                  placeholder="কম্বোর বিস্তারিত বিবরণ (ঐচ্ছিক)"
                  value={editingCombo.description}
                  onChange={(e) =>
                    setEditingCombo({ ...editingCombo, description: e.target.value })
                  }
                  className="p-3 rounded-xl border border-slate-200 bg-white text-sm sm:col-span-2"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Old Price (৳)"
                  value={editingCombo.oldPrice}
                  onChange={(e) =>
                    setEditingCombo({ ...editingCombo, oldPrice: Number(e.target.value) })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Combo Price (৳)"
                  value={editingCombo.price}
                  onChange={(e) =>
                    setEditingCombo({ ...editingCombo, price: Number(e.target.value) })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="স্টক সংখ্যা"
                  value={editingCombo.stock}
                  onChange={(e) =>
                    setEditingCombo({ ...editingCombo, stock: Number(e.target.value) })
                  }
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                />
                <label className="text-xs font-medium flex items-center gap-1.5 px-1">
                  <input
                    type="checkbox"
                    checked={editingCombo.active}
                    onChange={(e) =>
                      setEditingCombo({ ...editingCombo, active: e.target.checked })
                    }
                  />
                  সক্রিয় (Active)
                </label>
              </div>
              <ImagePickerField
                label="কম্বোর ছবি"
                value={editingCombo.image}
                onChange={(nextUrl) => setEditingCombo({ ...editingCombo, image: nextUrl })}
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-brand text-white text-sm font-semibold disabled:opacity-50"
                >
                  সংরক্ষণ
                </button>
                <button
                  type="button"
                  onClick={() => setEditingCombo(null)}
                  className="h-10 px-5 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  বাতিল
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {combos.map((cb) => (
              <div
                key={cb.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 flex justify-between items-center gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl border border-slate-200 overflow-hidden shrink-0">
                    <SafeImage
                      src={cb.image}
                      alt={cb.titleBn}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{cb.titleBn}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatBdt(cb.price)} (ছিল {formatBdt(cb.oldPrice)} · Save{' '}
                      {getDiscountPercent(cb.price, cb.oldPrice)}%) · স্টক {cb.stock} ·{' '}
                      {cb.active ? 'Active' : 'Hidden'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingCombo(cb)}
                    className="text-xs font-semibold text-brand"
                  >
                    সম্পাদনা
                  </button>
                  <ConfirmDeleteButton
                    confirmKey={`combo-${cb.id}`}
                    activeKey={confirmDeleteKey}
                    onRequest={setConfirmDeleteKey}
                    iconOnly
                    onConfirm={async () => {
                      await runAction(
                        async () => {
                          await deleteComboDoc(cb.id);
                          await refreshCatalog();
                        },
                        'কম্বো মুছে ফেলা হয়েছে',
                        'কম্বো মুছতে সমস্যা হয়েছে'
                      );
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* COUPONS */}
      {tab === 'coupons' && (
        <div className="space-y-5">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-slate-900">কুপন ({coupons.length})</h2>
            <button
              type="button"
              onClick={() =>
                setEditingCoupon({
                  id: '',
                  code: '',
                  discountType: 'flat',
                  value: 50,
                  minOrder: 500,
                  active: true,
                })
              }
              className="h-10 px-4 rounded-xl bg-brand text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              নতুন কুপন
            </button>
          </div>

          {editingCoupon && (
            <form
              onSubmit={handleSaveCoupon}
              className="bg-[#F8FAF8] border border-slate-200 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input
                required
                disabled={Boolean(editingCoupon.id)}
                placeholder="CODE (e.g. EID100)"
                value={editingCoupon.code}
                onChange={(e) =>
                  setEditingCoupon({
                    ...editingCoupon,
                    code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                  })
                }
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm uppercase disabled:bg-slate-100 disabled:text-slate-500"
              />
              <select
                value={editingCoupon.discountType}
                onChange={(e) =>
                  setEditingCoupon({
                    ...editingCoupon,
                    discountType: e.target.value as Coupon['discountType'],
                  })
                }
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
              >
                <option value="flat">Flat (৳)</option>
                <option value="percent">Percent (%)</option>
              </select>
              <input
                type="number"
                min={0}
                required
                placeholder="Value"
                value={editingCoupon.value}
                onChange={(e) =>
                  setEditingCoupon({ ...editingCoupon, value: Number(e.target.value) })
                }
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
              />
              <input
                type="number"
                min={0}
                required
                placeholder="Min Order (৳)"
                value={editingCoupon.minOrder}
                onChange={(e) =>
                  setEditingCoupon({ ...editingCoupon, minOrder: Number(e.target.value) })
                }
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
              />
              <div className="sm:col-span-4 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={editingCoupon.active}
                    onChange={(e) =>
                      setEditingCoupon({ ...editingCoupon, active: e.target.checked })
                    }
                  />
                  সক্রিয়
                </label>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-9 px-5 rounded-xl bg-brand text-white text-xs font-semibold disabled:opacity-50"
                  >
                    সংরক্ষণ
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingCoupon(null)}
                    className="h-9 px-4 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    বাতিল
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="space-y-2">
            {coupons.map((cp) => (
              <div
                key={cp.code}
                className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-brand">{cp.code}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {cp.discountType === 'flat' ? formatBdt(cp.value) : `${cp.value}%`} ছাড় ·
                    ন্যূনতম {formatBdt(cp.minOrder)} · {cp.active ? 'Active' : 'Inactive'}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingCoupon({ ...cp, id: cp.id || cp.code })}
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    সম্পাদনা
                  </button>
                  <ConfirmDeleteButton
                    confirmKey={`cpn-${cp.code}`}
                    activeKey={confirmDeleteKey}
                    onRequest={setConfirmDeleteKey}
                    iconOnly
                    onConfirm={async () => {
                      await runAction(
                        async () => {
                          await deleteCouponDoc(cp.code);
                          await loadAdminData();
                        },
                        'কুপন মুছে ফেলা হয়েছে',
                        'কুপন মুছতে সমস্যা হয়েছে'
                      );
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REVIEWS MODERATION */}
      {tab === 'reviews' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">গ্রাহক রিভিউ ({reviews.length})</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              গ্রাহকদের দেওয়া আসল রিভিউগুলো এখানে দেখা যাবে ও প্রয়োজনে মুছে ফেলা যাবে।
            </p>
          </div>
          {reviews.length === 0 ? (
            <div className="border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              এখনো কোনো গ্রাহক রিভিউ জমা হয়নি।
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{rev.authorName}</span>
                      <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-accent-dark">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        {rev.rating}/5
                      </span>
                      <span className="text-xs text-slate-500">· {rev.productName}</span>
                    </div>
                    <p className="text-sm text-slate-700">{rev.comment}</p>
                    <p className="text-[11px] text-slate-400">{formatOrderDate(rev.createdAt)}</p>
                  </div>
                  <ConfirmDeleteButton
                    confirmKey={`rev-${rev.id}`}
                    activeKey={confirmDeleteKey}
                    onRequest={setConfirmDeleteKey}
                    iconOnly
                    onConfirm={async () => {
                      await runAction(
                        async () => {
                          await deleteReviewDoc(rev.id);
                          await refreshCatalog();
                        },
                        'রিভিউ মুছে ফেলা হয়েছে',
                        'রিভিউ মুছতে সমস্যা হয়েছে'
                      );
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* HOME LAYOUT & SECTION TITLES */}
      {tab === 'home-layout' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 max-w-3xl"
        >
          <div>
            <h2 className="text-lg font-bold text-slate-900">হোম পেজ সেকশন ও শিরোনাম</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              যেকোনো সেকশন চালু বা বন্ধ করুন এবং সেকশনের শিরোনাম বাংলা বা ইংরেজিতে বদলে নিন।
            </p>
          </div>
          <div className="space-y-3">
            {HOME_SECTION_FIELDS.map((field) => {
              const checked = settingsForm[field.toggleKey] !== false;
              const titleVal = field.titleKey
                ? String(settingsForm[field.titleKey] ?? field.defaultTitle ?? '')
                : '';
              return (
                <div
                  key={field.toggleKey}
                  className="bg-[#F8FAF8] border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, [field.toggleKey]: e.target.checked })
                      }
                      className="w-4 h-4 accent-brand"
                    />
                    <span>{field.label}</span>
                  </label>
                  {field.titleKey && (
                    <input
                      value={titleVal}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          [field.titleKey!]: e.target.value,
                        })
                      }
                      placeholder={field.defaultTitle}
                      className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs sm:w-64"
                    />
                  )}
                </div>
              );
            })}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-6 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark disabled:opacity-50"
          >
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'হোম লেআউট সংরক্ষণ করুন'}
          </button>
        </form>
      )}

      {/* EDITABLE INFO & POLICY PAGES */}
      {tab === 'pages' && (
        <form
          onSubmit={handleSavePage}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 max-w-3xl"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">তথ্য ও নীতিমালা পেজ এডিটর</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                About, Contact, FAQ, ডেলিভারি, রিফান্ড ও অন্যান্য সব পেজের লেখা সরাসরি পরিবর্তন করুন।
              </p>
            </div>
            <select
              value={selectedPageSlug}
              onChange={(e) => setSelectedPageSlug(e.target.value as InfoPageDoc['slug'])}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAF8] text-xs font-semibold"
            >
              {INFO_PAGE_OPTIONS.map((opt) => (
                <option key={opt.slug} value={opt.slug}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">পেজের শিরোনাম</label>
              <input
                required
                value={pageForm.titleBn}
                onChange={(e) => setPageForm({ ...pageForm, titleBn: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">সাবটাইটেল</label>
              <input
                value={pageForm.subtitleBn}
                onChange={(e) => setPageForm({ ...pageForm, subtitleBn: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                অনুচ্ছেদসমূহ ({pageForm.sections.length}/20)
              </span>
              {pageForm.sections.length < 20 && (
                <button
                  type="button"
                  onClick={() =>
                    setPageForm({
                      ...pageForm,
                      sections: [...pageForm.sections, { heading: '', body: '' }],
                    })
                  }
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  + নতুন অনুচ্ছেদ যোগ করুন
                </button>
              )}
            </div>
            {pageForm.sections.map((sec, idx) => (
              <div
                key={idx}
                className="bg-[#F8FAF8] border border-slate-200 rounded-xl p-3.5 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    value={sec.heading}
                    onChange={(e) => {
                      const copy = [...pageForm.sections];
                      copy[idx] = { ...sec, heading: e.target.value };
                      setPageForm({ ...pageForm, sections: copy });
                    }}
                    placeholder="অনুচ্ছেদের শিরোনাম"
                    className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm font-medium"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPageForm({
                        ...pageForm,
                        sections: pageForm.sections.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg"
                    title="অনুচ্ছেদ মুছুন"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={sec.body}
                  onChange={(e) => {
                    const copy = [...pageForm.sections];
                    copy[idx] = { ...sec, body: e.target.value };
                    setPageForm({ ...pageForm, sections: copy });
                  }}
                  placeholder="বিস্তারিত লেখা লিখুন..."
                  className="w-full p-3 rounded-lg border border-slate-200 bg-white text-sm"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="h-11 px-6 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark disabled:opacity-50"
          >
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'পেজ সংরক্ষণ করুন'}
          </button>
        </form>
      )}

      {/* BRAND, THEME, SOCIAL, DELIVERY & CONTACT SETTINGS */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6 max-w-3xl"
        >
          <div>
            <h2 className="text-lg font-bold text-slate-900">ব্র্যান্ড, রঙ, ডেলিভারি ও যোগাযোগের তথ্য</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              এখানে পরিবর্তন করলে পুরো ওয়েবসাইটের হেডার, ফুটার, রঙ, ডেলিভারি চার্জ ও পেমেন্ট নম্বর আপডেট হবে।
            </p>
          </div>

          {/* Branding & Theme */}
          <div className="space-y-4 pb-5 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-800">ব্র্যান্ডিং ও থিম কালার</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">স্টোরের নাম (Brand Name)</label>
                <input
                  value={settingsForm.brandName || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, brandName: e.target.value })}
                  placeholder="নিখাঁদ ফুড"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ফুটার কপিরাইট লেখা</label>
                <input
                  value={settingsForm.copyrightText || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, copyrightText: e.target.value })
                  }
                  placeholder="© 2026 নিখাঁদ ফুড. সর্বস্বত্ব সংরক্ষিত।"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">ব্র্যান্ড পরিচিতি (ফুটারে দেখাবে)</label>
              <textarea
                rows={2}
                value={settingsForm.brandTagline || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, brandTagline: e.target.value })}
                className="w-full p-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <ImagePickerField
              label="লোগো ছবি (ফাঁকা রাখলে ডিফল্ট পাতা আইকন দেখাবে)"
              value={settingsForm.logoUrl || ''}
              allowEmpty
              maxDim={320}
              maxChars={110000}
              onError={showToast}
              onChange={(nextUrl) => setSettingsForm({ ...settingsForm, logoUrl: nextUrl })}
            />
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">মূল রঙ (Primary Color)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={settingsForm.primaryColor || '#14532D'}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, primaryColor: e.target.value })
                    }
                    className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer"
                  />
                  <input
                    value={settingsForm.primaryColor || '#14532D'}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, primaryColor: e.target.value })
                    }
                    className="w-28 h-10 px-2.5 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">হাইলাইট রঙ (Accent Color)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={settingsForm.accentColor || '#F28C28'}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, accentColor: e.target.value })
                    }
                    className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer"
                  />
                  <input
                    value={settingsForm.accentColor || '#F28C28'}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, accentColor: e.target.value })
                    }
                    className="w-28 h-10 px-2.5 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSettingsForm({
                    ...settingsForm,
                    primaryColor: '#14532D',
                    accentColor: '#F28C28',
                  })
                }
                className="h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                ডিফল্ট রঙ রিসেট
              </button>
            </div>
          </div>

          {/* Delivery & Contact */}
          <div className="space-y-4 pb-5 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-800">ডেলিভারি চার্জ, পেমেন্ট ও যোগাযোগ</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ঢাকার ভেতরে চার্জ (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={settingsForm.insideDhakaCharge}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, insideDhakaCharge: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ঢাকার বাইরে চার্জ (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={settingsForm.outsideDhakaCharge}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, outsideDhakaCharge: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ফোন নম্বর</label>
                <input
                  value={settingsForm.phone}
                  onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">WhatsApp নম্বর (digits)</label>
                <input
                  value={settingsForm.whatsapp}
                  onChange={(e) => setSettingsForm({ ...settingsForm, whatsapp: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ইমেইল</label>
                <input
                  value={settingsForm.email}
                  onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ঠিকানা</label>
                <input
                  value={settingsForm.address}
                  onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">bKash নম্বর</label>
                <input
                  value={settingsForm.bkashNumber}
                  onChange={(e) => setSettingsForm({ ...settingsForm, bkashNumber: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nagad নম্বর</label>
                <input
                  value={settingsForm.nagadNumber}
                  onChange={(e) => setSettingsForm({ ...settingsForm, nagadNumber: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">উপরের নোটিশ বার লেখা</label>
              <input
                value={settingsForm.announcement}
                onChange={(e) => setSettingsForm({ ...settingsForm, announcement: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {/* Social Links */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-800">সোশ্যাল মিডিয়া লিংক (ফাঁকা রাখলে দেখাবে না)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={settingsForm.facebookUrl || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, facebookUrl: e.target.value })}
                placeholder="Facebook URL"
                className="h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
              <input
                value={settingsForm.instagramUrl || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, instagramUrl: e.target.value })}
                placeholder="Instagram URL"
                className="h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
              <input
                value={settingsForm.youtubeUrl || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, youtubeUrl: e.target.value })}
                placeholder="YouTube URL"
                className="h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="h-11 px-6 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark disabled:opacity-50"
          >
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'সব সেটিংস সংরক্ষণ করুন'}
          </button>

          {/* Real Phone Call AI Bridge (Twilio Webhook) */}
          <div className="pt-5 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-brand shrink-0" />
                <h3 className="text-sm font-bold text-slate-800">
                  ফোন কল AI ব্রিজ (Twilio Webhook)
                </h3>
              </div>
              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                  phoneBridge?.configured
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {phoneBridge?.configured ? 'সংযুক্ত ও সক্রিয়' : 'Twilio কী যোগ বাকি'}
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              সার্ভারে রিয়েল ফোন কল রিসিভ করার বাংলা AI ব্রিজ প্রস্তুত আছে। আপনার Twilio নম্বর থেকে নিচের Webhook URL-এ কল পাঠালে AI বাংলায় কথা বলে উত্তর দেবে ও অর্ডার সরাসরি এই Admin Panel-এ জমা রাখবে।
            </p>

            {phoneBridge?.webhookUrl && (
              <div className="flex items-center gap-2 bg-[#F8FAF8] border border-slate-200 rounded-xl p-2.5">
                <code className="text-[11px] text-slate-800 truncate flex-1 select-all">
                  {phoneBridge.webhookUrl}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(phoneBridge.webhookUrl).then(() => {
                      setCopiedWebhook(true);
                      setTimeout(() => setCopiedWebhook(false), 2000);
                    });
                  }}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand text-white text-[11px] font-semibold hover:bg-brand-dark"
                >
                  <Copy className="w-3 h-3" />
                  {copiedWebhook ? 'কপি হয়েছে' : 'কপি করুন'}
                </button>
              </div>
            )}

            <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside bg-slate-50 border border-slate-200 rounded-xl p-3">
              <li>
                <strong>Settings &gt; Secrets</strong> প্যানেলে <code className="text-slate-800">TWILIO_ACCOUNT_SID</code>,{' '}
                <code className="text-slate-800">TWILIO_AUTH_TOKEN</code> ও{' '}
                <code className="text-slate-800">TWILIO_PHONE_NUMBER</code> যোগ করুন।
              </li>
              <li>
                Twilio Console-এ আপনার ফোন নম্বরের <strong>“A call comes in”</strong> সেটিংয়ে উপরের Webhook URL (HTTP POST) বসান।
              </li>
              <li>
                গ্রাহক সেই নম্বরে কল করলেই AI বাংলায় কথা বলবে এবং অর্ডার করলে সরাসরি স্টোরে সেভ হবে।
              </li>
            </ol>
          </div>
        </form>
      )}

      {/* CUSTOMERS */}
      {tab === 'customers' && (
        <div className="overflow-x-auto border border-slate-200 rounded-2xl bg-white">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8FAF8] text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="p-3">নাম</th>
                <th className="p-3">মোবাইল</th>
                <th className="p-3">ধরন</th>
                <th className="p-3">অর্ডার সংখ্যা</th>
                <th className="p-3 text-right">মোট কেনাকাটা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customerSummaries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    এখনো কোনো গ্রাহকের তথ্য পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                customerSummaries.map((c, idx) => (
                  <tr key={`${c.phone}-${idx}`}>
                    <td className="p-3 font-medium text-slate-900">{c.name}</td>
                    <td className="p-3 tabular-nums">{c.phone}</td>
                    <td className="p-3 text-xs text-slate-600">{c.type}</td>
                    <td className="p-3 tabular-nums">{c.orders}</td>
                    <td className="p-3 text-right font-bold text-brand tabular-nums">
                      {formatBdt(c.spent)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
