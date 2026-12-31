import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_SETTINGS,
  PLACEHOLDER_BANNERS,
  PLACEHOLDER_CATEGORIES,
  PLACEHOLDER_COMBOS,
  PLACEHOLDER_COUPONS,
  PLACEHOLDER_PRODUCTS,
} from '../data/placeholderCatalog';
import { INFO_PAGES } from '../data/infoPages';
import {
  Banner,
  Category,
  Combo,
  Coupon,
  InfoPageDoc,
  Order,
  OrderStatus,
  OrderTracking,
  Product,
  Review,
  StoreSettings,
  UserProfile,
} from '../types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { buildTrackingKey, generateOrderNumber, safeId, safeImageUrl } from './format';

export interface CatalogSnapshot {
  categories: Category[];
  products: Product[];
  banners: Banner[];
  combos: Combo[];
  settings: StoreSettings;
  reviews: Review[];
  infoPages: Record<InfoPageDoc['slug'], InfoPageDoc>;
  isFromFirestore: boolean;
}

export async function fetchPublicCatalog(): Promise<CatalogSnapshot> {
  const defaultInfoPages = { ...INFO_PAGES } as Record<InfoPageDoc['slug'], InfoPageDoc>;
  try {
    const [catSnap, prodSnap, banSnap, comboSnap, settingsSnap, revSnap, pagesSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'categories'), orderBy('sortOrder'), limit(50))),
        getDocs(query(collection(db, 'products'), limit(120))),
        getDocs(query(collection(db, 'banners'), orderBy('sortOrder'), limit(20))),
        getDocs(query(collection(db, 'combos'), limit(30))),
        getDoc(doc(db, 'settings', 'store')),
        getDocs(query(collection(db, 'reviews'), limit(50))),
        getDocs(query(collection(db, 'infoPages'), limit(20))),
      ]);

    const hasDbData = !catSnap.empty || !prodSnap.empty;

    const cleanPrefix = (text: string | undefined, prefix: string): string => {
      if (!text) return '';
      return text.startsWith(prefix) ? text.slice(prefix.length) : text;
    };

    const categories: Category[] = catSnap.empty
      ? PLACEHOLDER_CATEGORIES
      : catSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }));

    const products: Product[] = prodSnap.empty
      ? PLACEHOLDER_PRODUCTS
      : prodSnap.docs.map((d) => {
          const data = d.data() as Omit<Product, 'id'>;
          let description = cleanPrefix(data.description, 'প্লেসহোল্ডার বিবরণ: ');
          description = description
            .replace(' আপনার আসল সোর্সিং বিবরণ ও প্যাকিং তথ্য Admin Panel থেকে পরিবর্তন করুন।', '')
            .replace(' দাম ও বিস্তারিত তথ্য আপনার প্রকৃত পণ্য অনুযায়ী হালনাগাদ করুন।', '');
          return {
            id: d.id,
            ...data,
            description,
            isPlaceholder: false,
          };
        });

    const banners: Banner[] = banSnap.empty
      ? PLACEHOLDER_BANNERS
      : banSnap.docs.map((d) => {
          const data = d.data() as Omit<Banner, 'id'>;
          const subtitleBn = (data.subtitleBn || '')
            .replace(' — প্লেসহোল্ডার সংগ্রহ।', ' — বিশ্বস্ত সংগ্রহ।')
            .replace(' (প্লেসহোল্ডার অফার)', '');
          return { id: d.id, ...data, subtitleBn };
        });

    const combos: Combo[] = comboSnap.empty
      ? PLACEHOLDER_COMBOS
      : comboSnap.docs.map((d) => {
          const data = d.data() as Omit<Combo, 'id'>;
          return {
            id: d.id,
            ...data,
            description: cleanPrefix(data.description, 'প্লেসহোল্ডার কম্বো: '),
          };
        });

    const rawSettings: StoreSettings = settingsSnap.exists()
      ? { ...DEFAULT_SETTINGS, ...(settingsSnap.data() as Partial<StoreSettings>) }
      : DEFAULT_SETTINGS;
    const settings: StoreSettings = {
      ...rawSettings,
      phone:
        !rawSettings.phone || rawSettings.phone.trim() === '+880 1700-000000'
          ? DEFAULT_SETTINGS.phone
          : rawSettings.phone,
      whatsapp:
        !rawSettings.whatsapp || rawSettings.whatsapp.replace(/[^0-9]/g, '') === '8801700000000'
          ? DEFAULT_SETTINGS.whatsapp
          : rawSettings.whatsapp,
      email:
        rawSettings.email && rawSettings.email.includes('.example')
          ? ''
          : rawSettings.email,
      address:
        rawSettings.address && rawSettings.address.includes('(Placeholder)')
          ? DEFAULT_SETTINGS.address
          : rawSettings.address,
      bkashNumber:
        rawSettings.bkashNumber && rawSettings.bkashNumber.includes('Placeholder')
          ? DEFAULT_SETTINGS.bkashNumber
          : rawSettings.bkashNumber,
      nagadNumber:
        rawSettings.nagadNumber && rawSettings.nagadNumber.includes('Placeholder')
          ? DEFAULT_SETTINGS.nagadNumber
          : rawSettings.nagadNumber,
      announcement:
        rawSettings.announcement && rawSettings.announcement.includes('ডেমো প্লেসহোল্ডার')
          ? DEFAULT_SETTINGS.announcement
          : rawSettings.announcement,
      brandName:
        !rawSettings.brandName || rawSettings.brandName.trim() === 'Basar Bazar'
          ? DEFAULT_SETTINGS.brandName
          : rawSettings.brandName,
      copyrightText:
        !rawSettings.copyrightText ||
        rawSettings.copyrightText.includes('Basar Bazar')
          ? DEFAULT_SETTINGS.copyrightText
          : rawSettings.copyrightText,
    };

    const reviews: Review[] = revSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Review, 'id'>),
    }));

    const infoPages = { ...defaultInfoPages };
    for (const d of pagesSnap.docs) {
      const data = d.data() as InfoPageDoc;
      if (data.slug && data.slug in infoPages) {
        const hasLegacyPlaceholder =
          (data.subtitleBn || '').includes('প্লেসহোল্ডার') ||
          (data.sections || []).some(
            (s) =>
              (s.heading || '').includes('প্লেসহোল্ডার') ||
              (s.body || '').includes('প্লেসহোল্ডার') ||
              (s.body || '').includes('Admin Panel → Settings')
          );
        infoPages[data.slug] = hasLegacyPlaceholder ? defaultInfoPages[data.slug] : data;
      }
    }

    return {
      categories,
      products,
      banners,
      combos,
      settings,
      reviews,
      infoPages,
      isFromFirestore: hasDbData,
    };
  } catch (error) {
    console.warn('Using starter placeholder catalog while Firestore initializes:', error);
    return {
      categories: PLACEHOLDER_CATEGORIES,
      products: PLACEHOLDER_PRODUCTS,
      banners: PLACEHOLDER_BANNERS,
      combos: PLACEHOLDER_COMBOS,
      settings: DEFAULT_SETTINGS,
      reviews: [],
      infoPages: defaultInfoPages,
      isFromFirestore: false,
    };
  }
}

export async function seedStarterCatalogToFirestore(): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const c of PLACEHOLDER_CATEGORIES) {
      batch.set(doc(db, 'categories', c.id), {
        nameBn: c.nameBn,
        nameEn: c.nameEn,
        slug: c.slug,
        image: c.image,
        subcategories: c.subcategories,
        sortOrder: c.sortOrder,
        featured: c.featured,
      });
    }
    for (const b of PLACEHOLDER_BANNERS) {
      batch.set(doc(db, 'banners', b.id), {
        slot: b.slot,
        titleBn: b.titleBn,
        subtitleBn: b.subtitleBn,
        ctaLabel: b.ctaLabel,
        ctaLink: b.ctaLink,
        image: b.image,
        sortOrder: b.sortOrder,
        active: b.active,
      });
    }
    for (const cb of PLACEHOLDER_COMBOS) {
      batch.set(doc(db, 'combos', cb.id), {
        titleBn: cb.titleBn,
        titleEn: cb.titleEn,
        description: cb.description,
        itemsSummary: cb.itemsSummary,
        oldPrice: cb.oldPrice,
        price: cb.price,
        stock: cb.stock,
        image: cb.image,
        active: cb.active,
      });
    }
    for (const cp of PLACEHOLDER_COUPONS) {
      batch.set(doc(db, 'coupons', cp.code), {
        code: cp.code,
        discountType: cp.discountType,
        value: cp.value,
        minOrder: cp.minOrder,
        active: cp.active,
      });
    }
    batch.set(doc(db, 'settings', 'store'), {
      ...DEFAULT_SETTINGS,
      updatedAt: serverTimestamp(),
    });
    for (const p of Object.values(INFO_PAGES)) {
      batch.set(doc(db, 'infoPages', p.slug), {
        slug: p.slug,
        titleBn: p.titleBn,
        subtitleBn: p.subtitleBn,
        sections: p.sections,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    // Separate batch for products so batch stays compact
    const prodBatch = writeBatch(db);
    for (const p of PLACEHOLDER_PRODUCTS) {
      prodBatch.set(doc(db, 'products', p.id), {
        nameBn: p.nameBn,
        nameEn: p.nameEn,
        slug: p.slug,
        categorySlug: p.categorySlug,
        subcategory: p.subcategory || '',
        description: p.description,
        price: p.price,
        oldPrice: p.oldPrice ?? 0,
        stock: p.stock,
        badge: p.badge,
        images: p.images,
        variants: p.variants,
        isTopSelling: Boolean(p.isTopSelling),
        isCookingEssential: Boolean(p.isCookingEssential),
        isJustForYou: Boolean(p.isJustForYou),
        isOffer: Boolean(p.isOffer),
        isPlaceholder: Boolean(p.isPlaceholder),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await prodBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'catalog_seed');
  }
}

export async function lookupCoupon(codeRaw: string): Promise<Coupon | null> {
  const code = codeRaw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code || code.length < 2) return null;
  try {
    const snap = await getDoc(doc(db, 'coupons', code));
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<Coupon, 'id'>) };
    }
    // Check starter placeholder coupons if DB isn't seeded yet
    const fallback = PLACEHOLDER_COUPONS.find((c) => c.code === code);
    return fallback || null;
  } catch (error) {
    console.warn('Coupon lookup failed:', error);
    return null;
  }
}

export interface PlaceOrderInput {
  customerName: string;
  phone: string;
  address: string;
  deliveryArea: Order['deliveryArea'];
  deliveryCharge: number;
  paymentMethod: Order['paymentMethod'];
  paymentPhone?: string;
  transactionId?: string;
  couponCode?: string;
  subtotal: number;
  discountAmount: number;
  total: number;
  items: Order['items'];
}

export async function placeOrderAtomic(input: PlaceOrderInput): Promise<{
  orderId: string;
  orderNumber: string;
}> {
  const orderNumber = generateOrderNumber();
  const orderId = safeId(`${orderNumber}-${Date.now()}`);
  const trackingKey = buildTrackingKey(orderNumber, input.phone);
  const uid = auth.currentUser?.uid ?? null;
  const itemCount = input.items.reduce((sum, item) => sum + item.quantity, 0);

  const orderPayload: Record<string, unknown> = {
    orderNumber,
    userId: uid,
    customerName: input.customerName.trim().slice(0, 120),
    phone: input.phone.trim().slice(0, 20),
    address: input.address.trim().slice(0, 500),
    deliveryArea: input.deliveryArea,
    deliveryCharge: Math.max(0, Math.round(input.deliveryCharge)),
    paymentMethod: input.paymentMethod,
    subtotal: Math.max(0, Math.round(input.subtotal)),
    discountAmount: Math.max(0, Math.round(input.discountAmount)),
    total: Math.max(0, Math.round(input.total)),
    items: input.items.slice(0, 50).map((it) => ({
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

  if (input.paymentPhone?.trim()) {
    orderPayload.paymentPhone = input.paymentPhone.trim().slice(0, 20);
  }
  if (input.transactionId?.trim()) {
    orderPayload.transactionId = input.transactionId.trim().slice(0, 64);
  }
  if (input.couponCode?.trim()) {
    orderPayload.couponCode = input.couponCode.trim().toUpperCase().slice(0, 32);
  }

  const trackingPayload = {
    orderNumber,
    status: 'Pending',
    deliveryArea: input.deliveryArea,
    paymentMethod: input.paymentMethod,
    itemCount: Math.max(1, itemCount),
    total: Math.max(0, Math.round(input.total)),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', orderId), orderPayload);
    batch.set(doc(db, 'orderTracking', trackingKey), trackingPayload);
    await batch.commit();
    return { orderId, orderNumber };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function trackOrderByNumberAndPhone(
  orderNumber: string,
  phone: string
): Promise<OrderTracking | null> {
  const key = buildTrackingKey(orderNumber, phone);
  if (!orderNumber.trim() || !phone.trim() || !/^[a-zA-Z0-9_-]+$/.test(key)) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'orderTracking', key));
    if (!snap.exists()) return null;
    return snap.data() as OrderTracking;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `orderTracking/${key}`);
  }
}

export async function fetchUserOrders(uid: string): Promise<Order[]> {
  try {
    const q = query(
      collection(db, 'orders'),
      where('userId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function fetchAllOrdersForAdmin(): Promise<Order[]> {
  try {
    const snap = await getDocs(query(collection(db, 'orders'), limit(150)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function updateOrderStatusAdmin(
  order: Order,
  newStatus: OrderStatus
): Promise<void> {
  const trackingKey = buildTrackingKey(order.orderNumber, order.phone);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', order.id), {
      status: newStatus,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'orderTracking', trackingKey), {
      status: newStatus,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function deleteOrderAdmin(order: Order): Promise<void> {
  const trackingKey = buildTrackingKey(order.orderNumber, order.phone);
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'orders', order.id));
    batch.delete(doc(db, 'orderTracking', trackingKey));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `orders/${order.id}`);
  }
}

export async function submitProductReview(params: {
  productId: string;
  productName: string;
  authorName: string;
  rating: number;
  comment: string;
}): Promise<Review> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('রিভিউ দিতে অনুগ্রহ করে আগে সাইন ইন করুন।');
  const reviewId = safeId(`rev-${params.productId}-${Date.now()}`);
  const payload = {
    productId: params.productId,
    productName: params.productName.slice(0, 160),
    userId: uid,
    authorName: params.authorName.trim().slice(0, 80),
    rating: Math.max(1, Math.min(5, Math.round(params.rating))),
    comment: params.comment.trim().slice(0, 600),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'reviews', reviewId), payload);
    return {
      id: reviewId,
      ...payload,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reviews/${reviewId}`);
  }
}

export async function deleteReviewDoc(reviewId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reviews', reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reviews/${reviewId}`);
  }
}

// ---- Admin CRUD helpers ----
export async function saveProductDoc(product: Product): Promise<void> {
  const id = safeId(product.id || product.slug || product.nameEn);
  const path = `products/${id}`;
  const ref = doc(db, 'products', id);
  const cleanImages = product.images.map((u) => safeImageUrl(u) || '').filter(Boolean).slice(0, 8);
  if (cleanImages.length === 0) {
    throw new Error('কমপক্ষে একটি বৈধ পণ্যের ছবি যোগ করুন।');
  }
  const commonFields = {
    nameBn: product.nameBn.trim().slice(0, 160),
    nameEn: product.nameEn.trim().slice(0, 160),
    slug: safeId(product.slug || product.nameEn),
    categorySlug: product.categorySlug,
    subcategory: product.subcategory || '',
    description: product.description.trim().slice(0, 2000),
    price: Math.max(0, Number(product.price)),
    oldPrice: Math.max(0, Number(product.oldPrice || 0)),
    stock: Math.max(0, Math.round(Number(product.stock))),
    badge: product.badge,
    images: cleanImages,
    variants: product.variants.slice(0, 12),
    isTopSelling: Boolean(product.isTopSelling),
    isCookingEssential: Boolean(product.isCookingEssential),
    isJustForYou: Boolean(product.isJustForYou),
    isOffer: Boolean(product.isOffer),
    isPlaceholder: Boolean(product.isPlaceholder),
    updatedAt: serverTimestamp(),
  };
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, commonFields);
    } else {
      await setDoc(ref, {
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductDoc(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function saveCategoryDoc(category: Category): Promise<void> {
  const id = safeId(category.id || category.slug);
  try {
    await setDoc(doc(db, 'categories', id), {
      nameBn: category.nameBn.trim().slice(0, 100),
      nameEn: category.nameEn.trim().slice(0, 100),
      slug: safeId(category.slug),
      image: (category.image || '').trim().slice(0, 160000),
      subcategories: category.subcategories.slice(0, 20),
      sortOrder: Number(category.sortOrder) || 0,
      featured: Boolean(category.featured),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${id}`);
  }
}

export async function deleteCategoryDoc(categoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export async function saveBannerDoc(banner: Banner): Promise<void> {
  const id = safeId(banner.id || `banner-${Date.now()}`);
  try {
    await setDoc(doc(db, 'banners', id), {
      slot: banner.slot,
      titleBn: banner.titleBn.trim().slice(0, 140),
      subtitleBn: banner.subtitleBn.trim().slice(0, 260),
      ctaLabel: banner.ctaLabel.trim().slice(0, 50),
      ctaLink: banner.ctaLink.trim().slice(0, 200),
      image: banner.image.trim().slice(0, 260000),
      sortOrder: Number(banner.sortOrder) || 0,
      active: Boolean(banner.active),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `banners/${id}`);
  }
}

export async function deleteBannerDoc(bannerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'banners', bannerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `banners/${bannerId}`);
  }
}

export async function saveComboDoc(combo: Combo): Promise<void> {
  const id = safeId(combo.id || `combo-${Date.now()}`);
  try {
    await setDoc(doc(db, 'combos', id), {
      titleBn: combo.titleBn.trim().slice(0, 160),
      titleEn: combo.titleEn.trim().slice(0, 160),
      description: (combo.description || '').trim().slice(0, 1000),
      itemsSummary: combo.itemsSummary.trim().slice(0, 400),
      oldPrice: Math.max(0, Number(combo.oldPrice)),
      price: Math.max(0, Number(combo.price)),
      stock: Math.max(0, Math.round(Number(combo.stock))),
      image: combo.image.trim().slice(0, 160000),
      active: Boolean(combo.active),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `combos/${id}`);
  }
}

export async function deleteComboDoc(comboId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'combos', comboId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `combos/${comboId}`);
  }
}

export async function fetchAllCouponsForAdmin(): Promise<Coupon[]> {
  try {
    const snap = await getDocs(query(collection(db, 'coupons'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'coupons');
  }
}

export async function saveCouponDoc(coupon: Coupon): Promise<void> {
  const code = coupon.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  try {
    await setDoc(doc(db, 'coupons', code), {
      code,
      discountType: coupon.discountType,
      value: Math.max(0, Number(coupon.value)),
      minOrder: Math.max(0, Number(coupon.minOrder)),
      active: Boolean(coupon.active),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `coupons/${code}`);
  }
}

export async function deleteCouponDoc(code: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'coupons', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `coupons/${code}`);
  }
}

export async function saveStoreSettings(settings: StoreSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'store'), {
      insideDhakaCharge: Math.max(0, Number(settings.insideDhakaCharge)),
      outsideDhakaCharge: Math.max(0, Number(settings.outsideDhakaCharge)),
      phone: settings.phone.trim().slice(0, 30),
      whatsapp: settings.whatsapp.trim().slice(0, 30),
      email: settings.email.trim().slice(0, 120),
      address: settings.address.trim().slice(0, 240),
      bkashNumber: settings.bkashNumber.trim().slice(0, 60),
      nagadNumber: settings.nagadNumber.trim().slice(0, 60),
      announcement: (settings.announcement || '').trim().slice(0, 200),
      brandName: (settings.brandName || 'নিখাঁদ ফুড').trim().slice(0, 60),
      brandTagline: (settings.brandTagline || '').trim().slice(0, 400),
      logoUrl: (settings.logoUrl || '').trim().slice(0, 120000),
      primaryColor: (settings.primaryColor || '#14532D').trim().slice(0, 20),
      accentColor: (settings.accentColor || '#F28C28').trim().slice(0, 20),
      facebookUrl: (settings.facebookUrl || '').trim().slice(0, 300),
      instagramUrl: (settings.instagramUrl || '').trim().slice(0, 300),
      youtubeUrl: (settings.youtubeUrl || '').trim().slice(0, 300),
      copyrightText: (settings.copyrightText || '').trim().slice(0, 200),
      showHero: settings.showHero ?? true,
      showCategories: settings.showCategories ?? true,
      showTopSelling: settings.showTopSelling ?? true,
      showHoney: settings.showHoney ?? true,
      showCombos: settings.showCombos ?? true,
      showDates: settings.showDates ?? true,
      showWidePromo: settings.showWidePromo ?? true,
      showCooking: settings.showCooking ?? true,
      showJustForYou: settings.showJustForYou ?? true,
      showReviews: settings.showReviews ?? true,
      categoriesTitle: (settings.categoriesTitle || 'জনপ্রিয় ক্যাটাগরি').trim().slice(0, 120),
      topSellingTitle: (settings.topSellingTitle || 'সর্বাধিক বিক্রিত পণ্য').trim().slice(0, 120),
      honeyTitle: (settings.honeyTitle || 'খাঁটি প্রাকৃতিক মধু').trim().slice(0, 120),
      combosTitle: (settings.combosTitle || 'এক্সক্লুসিভ কম্বো ডিলস').trim().slice(0, 120),
      datesTitle: (settings.datesTitle || 'প্রিমিয়াম খেজুর সংগ্রহ').trim().slice(0, 120),
      cookingTitle: (settings.cookingTitle || 'রান্নার প্রয়োজনীয় উপাদান').trim().slice(0, 120),
      justForYouTitle: (settings.justForYouTitle || 'আপনার জন্য বাছাইকৃত').trim().slice(0, 120),
      reviewsTitle: (settings.reviewsTitle || 'গ্রাহকদের মতামত').trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/store');
  }
}

export async function saveInfoPageDoc(page: InfoPageDoc): Promise<void> {
  try {
    await setDoc(doc(db, 'infoPages', page.slug), {
      slug: page.slug,
      titleBn: page.titleBn.trim().slice(0, 160),
      subtitleBn: page.subtitleBn.trim().slice(0, 300),
      sections: page.sections.slice(0, 20).map((s) => ({
        heading: s.heading.trim().slice(0, 160),
        body: s.body.trim().slice(0, 2000),
      })),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `infoPages/${page.slug}`);
  }
}

export async function ensureUserProfile(profile: {
  uid: string;
  displayName: string;
  email: string;
  photoUrl?: string;
}): Promise<UserProfile> {
  const ref = doc(db, 'users', profile.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const payload = {
      uid: profile.uid,
      displayName: (profile.displayName || 'নিখাঁদ ফুড Customer').trim().slice(0, 120),
      email: (profile.email || '').trim().slice(0, 160),
      phone: '',
      address: '',
      photoUrl: (safeImageUrl(profile.photoUrl) || '').slice(0, 60000),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      uid: payload.uid,
      displayName: payload.displayName,
      email: payload.email,
      phone: '',
      address: '',
      photoUrl: payload.photoUrl,
    };
  } catch (error) {
    console.warn('Could not ensure user profile:', error);
    return {
      uid: profile.uid,
      displayName: profile.displayName,
      email: profile.email,
      photoUrl: profile.photoUrl || '',
    };
  }
}

export async function upsertUserProfile(profile: {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  address?: string;
  photoUrl?: string;
}): Promise<UserProfile> {
  const ref = doc(db, 'users', profile.uid);
  const clean = {
    displayName: (profile.displayName || 'Customer').trim().slice(0, 120),
    email: (profile.email || '').trim().slice(0, 160),
    phone: (profile.phone || '').trim().slice(0, 20),
    address: (profile.address || '').trim().slice(0, 500),
    photoUrl: (safeImageUrl(profile.photoUrl) || '').slice(0, 60000),
  };
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: profile.uid,
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return { uid: profile.uid, ...clean };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${profile.uid}`);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    console.warn('Could not fetch user profile:', error);
    return null;
  }
}

export async function fetchAllCustomersForAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(150)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function syncWishlistItem(
  uid: string,
  productId: string,
  add: boolean
): Promise<void> {
  const ref = doc(db, 'users', uid, 'wishlist', safeId(productId));
  try {
    if (add) {
      await setDoc(ref, {
        productId: safeId(productId),
        addedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/wishlist/${productId}`);
  }
}

export async function fetchUserWishlistIds(uid: string): Promise<string[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'wishlist'), limit(100)));
    return snap.docs.map((d) => (d.data() as { productId: string }).productId);
  } catch (error) {
    console.warn('Could not load wishlist:', error);
    return [];
  }
}
