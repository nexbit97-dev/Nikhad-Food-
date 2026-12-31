export type ProductBadge = 'none' | 'Best Selling' | 'New' | 'Pre-order';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type DeliveryArea = 'inside_dhaka' | 'outside_dhaka';

export type PaymentMethod = 'cod' | 'bkash' | 'nagad';

export interface ProductVariant {
  id: string;
  label: string;
  price: number;
  oldPrice?: number;
  stock: number;
}

export interface Category {
  id: string;
  nameBn: string;
  nameEn: string;
  slug: string;
  image: string;
  subcategories: string[];
  sortOrder: number;
  featured: boolean;
}

export interface Product {
  id: string;
  nameBn: string;
  nameEn: string;
  slug: string;
  categorySlug: string;
  subcategory: string;
  description: string;
  price: number;
  oldPrice?: number;
  stock: number;
  badge: ProductBadge;
  images: string[];
  variants: ProductVariant[];
  isTopSelling?: boolean;
  isCookingEssential?: boolean;
  isJustForYou?: boolean;
  isOffer?: boolean;
  isPlaceholder?: boolean;
}

export interface Banner {
  id: string;
  slot: 'hero' | 'wide_promo';
  titleBn: string;
  subtitleBn: string;
  ctaLabel: string;
  ctaLink: string;
  image: string;
  sortOrder: number;
  active: boolean;
}

export interface Combo {
  id: string;
  titleBn: string;
  titleEn: string;
  description: string;
  itemsSummary: string;
  oldPrice: number;
  price: number;
  stock: number;
  image: string;
  active: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'flat' | 'percent';
  value: number;
  minOrder: number;
  active: boolean;
}

export interface CartItem {
  key: string; // productId::variantId or combo::comboId
  type: 'product' | 'combo';
  productId: string;
  variantId?: string;
  variantLabel?: string;
  nameBn: string;
  nameEn: string;
  price: number;
  oldPrice?: number;
  image: string;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  nameBn: string;
  variantLabel: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId?: string | null;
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
  items: OrderItem[];
  status: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTracking {
  orderNumber: string;
  status: OrderStatus;
  deliveryArea: DeliveryArea;
  paymentMethod: PaymentMethod;
  itemCount: number;
  total: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  productName: string;
  userId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  address?: string;
  photoUrl?: string;
  updatedAt?: unknown;
}

export interface InfoPageSection {
  heading: string;
  body: string;
}

export interface InfoPageDoc {
  slug:
    | 'about'
    | 'contact'
    | 'faq'
    | 'how-to-order'
    | 'shipping'
    | 'refund'
    | 'exchange'
    | 'privacy'
    | 'terms';
  titleBn: string;
  subtitleBn: string;
  sections: InfoPageSection[];
  updatedAt?: unknown;
}

export interface StoreSettings {
  insideDhakaCharge: number;
  outsideDhakaCharge: number;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  bkashNumber: string;
  nagadNumber: string;
  announcement: string;
  brandName?: string;
  brandTagline?: string;
  logoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  youtubeUrl?: string;
  copyrightText?: string;
  showHero?: boolean;
  showCategories?: boolean;
  showTopSelling?: boolean;
  showHoney?: boolean;
  showCombos?: boolean;
  showDates?: boolean;
  showWidePromo?: boolean;
  showCooking?: boolean;
  showJustForYou?: boolean;
  showReviews?: boolean;
  categoriesTitle?: string;
  topSellingTitle?: string;
  honeyTitle?: string;
  combosTitle?: string;
  datesTitle?: string;
  cookingTitle?: string;
  justForYouTitle?: string;
  reviewsTitle?: string;
  updatedAt?: unknown;
}

export type PageRoute =
  | { page: 'home' }
  | { page: 'category'; slug: string; subcategory?: string }
  | { page: 'product'; id: string }
  | { page: 'cart' }
  | { page: 'checkout' }
  | { page: 'track-order'; orderNumber?: string }
  | { page: 'account' }
  | { page: 'wishlist' }
  | { page: 'combos' }
  | { page: 'offers' }
  | { page: 'search'; query: string }
  | { page: 'admin' }
  | {
      page: 'info';
      slug:
        | 'about'
        | 'contact'
        | 'faq'
        | 'how-to-order'
        | 'shipping'
        | 'refund'
        | 'exchange'
        | 'privacy'
        | 'terms';
    };
