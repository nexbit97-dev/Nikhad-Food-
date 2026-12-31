import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Banner,
  CartItem,
  Category,
  Combo,
  InfoPageDoc,
  PageRoute,
  Product,
  ProductVariant,
  Review,
  StoreSettings,
  UserProfile,
} from '../types';
import { INFO_PAGES } from '../data/infoPages';
import {
  DEFAULT_SETTINGS,
  PLACEHOLDER_BANNERS,
  PLACEHOLDER_CATEGORIES,
  PLACEHOLDER_COMBOS,
  PLACEHOLDER_PRODUCTS,
} from '../data/placeholderCatalog';
import { auth, googleProvider, isAdminUser, testConnection } from '../lib/firebase';
import {
  ensureUserProfile,
  fetchPublicCatalog,
  fetchUserWishlistIds,
  syncWishlistItem,
} from '../lib/storeService';

const CART_STORAGE_KEY = 'basar_bazar_cart_v1';
const WISHLIST_STORAGE_KEY = 'basar_bazar_wishlist_v1';
const THEME_STORAGE_KEY = 'nikhad_theme_v1';

export type ThemeMode = 'light' | 'dark';

interface StoreContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  route: PageRoute;
  navigate: (next: PageRoute) => void;
  navigateHref: (href: string) => void;
  user: User | null;
  userProfile: UserProfile | null;
  setUserProfile: (profile: UserProfile | null) => void;
  authReady: boolean;
  isAdmin: boolean;
  signInGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  categories: Category[];
  products: Product[];
  banners: Banner[];
  combos: Combo[];
  settings: StoreSettings;
  reviews: Review[];
  infoPages: Record<InfoPageDoc['slug'], InfoPageDoc>;
  isFromFirestore: boolean;
  loadingCatalog: boolean;
  refreshCatalog: () => Promise<void>;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  mobileSearchOpen: boolean;
  setMobileSearchOpen: (open: boolean) => void;
  addToCart: (product: Product, variant?: ProductVariant, qty?: number, openDrawer?: boolean) => void;
  addComboToCart: (combo: Combo, qty?: number, openDrawer?: boolean) => void;
  updateCartQty: (key: string, qty: number) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;
  wishlistIds: string[];
  toggleWishlist: (productId: string) => void;
  toast: string | null;
  showToast: (msg: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function parseRouteFromHash(): PageRoute {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  if (parts.length === 0) return { page: 'home' };
  const head = parts[0];
  if (head === 'category' && parts[1]) {
    const params = new URLSearchParams(queryPart || '');
    return { page: 'category', slug: parts[1], subcategory: params.get('sub') || undefined };
  }
  if (head === 'product' && parts[1]) return { page: 'product', id: parts[1] };
  if (head === 'cart') return { page: 'cart' };
  if (head === 'checkout') return { page: 'checkout' };
  if (head === 'track-order') {
    const params = new URLSearchParams(queryPart || '');
    return { page: 'track-order', orderNumber: params.get('order') || undefined };
  }
  if (head === 'account') return { page: 'account' };
  if (head === 'wishlist') return { page: 'wishlist' };
  if (head === 'combos') return { page: 'combos' };
  if (head === 'offers') return { page: 'offers' };
  if (head === 'admin') return { page: 'admin' };
  if (head === 'search') {
    const params = new URLSearchParams(queryPart || '');
    return { page: 'search', query: params.get('q') || '' };
  }
  const infoSlugs = ['about', 'contact', 'faq', 'how-to-order', 'shipping', 'refund', 'exchange', 'privacy', 'terms'];
  if (infoSlugs.includes(head)) {
    return { page: 'info', slug: head as Extract<PageRoute, { page: 'info' }>['slug'] };
  }
  return { page: 'home' };
}

function routeToHash(route: PageRoute): string {
  switch (route.page) {
    case 'home':
      return '#/';
    case 'category':
      return route.subcategory
        ? `#/category/${route.slug}?sub=${encodeURIComponent(route.subcategory)}`
        : `#/category/${route.slug}`;
    case 'product':
      return `#/product/${route.id}`;
    case 'cart':
      return '#/cart';
    case 'checkout':
      return '#/checkout';
    case 'track-order':
      return route.orderNumber
        ? `#/track-order?order=${encodeURIComponent(route.orderNumber)}`
        : '#/track-order';
    case 'account':
      return '#/account';
    case 'wishlist':
      return '#/wishlist';
    case 'combos':
      return '#/combos';
    case 'offers':
      return '#/offers';
    case 'admin':
      return '#/admin';
    case 'search':
      return `#/search?q=${encodeURIComponent(route.query)}`;
    case 'info':
      return `#/${route.slug}`;
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<PageRoute>(() => parseRouteFromHash());
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [categories, setCategories] = useState<Category[]>(PLACEHOLDER_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(PLACEHOLDER_PRODUCTS);
  const [banners, setBanners] = useState<Banner[]>(PLACEHOLDER_BANNERS);
  const [combos, setCombos] = useState<Combo[]>(PLACEHOLDER_COMBOS);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [infoPages, setInfoPages] = useState<Record<InfoPageDoc['slug'], InfoPageDoc>>(
    () => ({ ...INFO_PAGES } as Record<InfoPageDoc['slug'], InfoPageDoc>)
  );
  const [isFromFirestore, setIsFromFirestore] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(WISHLIST_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0B1510' : '#14532D');
    }
    const appleStatus = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (appleStatus) {
      appleStatus.setAttribute('content', isDark ? 'black-translucent' : 'default');
    }
  }, [theme]);

  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist cart & wishlist locally
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore storage errors
    }
  }, [wishlistIds]);

  // Hash navigation listener
  useEffect(() => {
    const onHash = () => {
      setRoute(parseRouteFromHash());
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((next: PageRoute) => {
    const hash = routeToHash(next);
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    } else {
      setRoute(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
  }, []);

  const navigateHref = useCallback(
    (href: string) => {
      const normalized = href.startsWith('#') ? href.slice(1) : href;
      window.location.hash = normalized.startsWith('/') ? normalized : `/${normalized}`;
      setMobileMenuOpen(false);
    },
    []
  );

  // Dynamic SEO title sync
  useEffect(() => {
    const bName = settings.brandName || 'নিখাঁদ ফুড';
    let title = `${bName} – খাঁটি অর্গানিক ও ঐতিহ্যবাহী খাবার | বাংলাদেশ`;
    if (route.page === 'category') {
      const cat = categories.find((c) => c.slug === route.slug);
      title = `${cat ? cat.nameBn : route.slug} | ${bName}`;
    } else if (route.page === 'product') {
      const prod = products.find((p) => p.id === route.id);
      title = `${prod ? prod.nameBn : 'পণ্য'} | ${bName}`;
    } else if (route.page === 'combos') {
      title = `কম্বো প্যাক ও সাশ্রয়ী অফার | ${bName}`;
    } else if (route.page === 'offers') {
      title = `অফার জোন | ${bName}`;
    } else if (route.page === 'checkout') {
      title = `চেকআউট | ${bName}`;
    } else if (route.page === 'cart') {
      title = `শপিং কার্ট | ${bName}`;
    } else if (route.page === 'track-order') {
      title = `অর্ডার ট্র্যাকিং | ${bName}`;
    } else if (route.page === 'admin') {
      title = `Admin Panel | ${bName}`;
    } else if (route.page === 'wishlist') {
      title = `উইশলিস্ট | ${bName}`;
    } else if (route.page === 'account') {
      title = `আমার অ্যাকাউন্ট | ${bName}`;
    }
    document.title = title;
  }, [route, categories, products, settings.brandName]);

  // Apply editable brand theme colors to document CSS variables (dark-mode aware)
  useEffect(() => {
    const root = document.documentElement.style;
    const isDark = theme === 'dark';
    if (settings.primaryColor && /^#[0-9a-fA-F]{6}$/.test(settings.primaryColor)) {
      root.setProperty('--color-brand', settings.primaryColor);
      root.setProperty('--color-brand-dark', `color-mix(in srgb, ${settings.primaryColor} 80%, black)`);
      root.setProperty('--color-brand-light', `color-mix(in srgb, ${settings.primaryColor} 82%, white)`);
      root.setProperty(
        '--color-brand-soft',
        isDark
          ? `color-mix(in srgb, ${settings.primaryColor} 22%, #111b15)`
          : `color-mix(in srgb, ${settings.primaryColor} 8%, white)`
      );
    }
    if (settings.accentColor && /^#[0-9a-fA-F]{6}$/.test(settings.accentColor)) {
      root.setProperty('--color-accent', settings.accentColor);
      root.setProperty('--color-accent-dark', `color-mix(in srgb, ${settings.accentColor} 84%, black)`);
      root.setProperty(
        '--color-accent-soft',
        isDark
          ? `color-mix(in srgb, ${settings.accentColor} 18%, #181410)`
          : `color-mix(in srgb, ${settings.accentColor} 10%, white)`
      );
    }
  }, [settings.primaryColor, settings.accentColor, theme]);

  // Boot Firestore connectivity check + load catalog
  const refreshCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const snap = await fetchPublicCatalog();
      setCategories(snap.categories);
      setProducts(snap.products);
      setBanners(snap.banners);
      setCombos(snap.combos);
      setSettings(snap.settings);
      setReviews(snap.reviews);
      setInfoPages(snap.infoPages);
      setIsFromFirestore(snap.isFromFirestore);
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    void refreshCatalog();
  }, [refreshCatalog]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const prof = await ensureUserProfile({
            uid: nextUser.uid,
            displayName: nextUser.displayName || 'নিখাঁদ ফুড Customer',
            email: nextUser.email || '',
            photoUrl: nextUser.photoURL || '',
          });
          setUserProfile(prof);
          const remoteWish = await fetchUserWishlistIds(nextUser.uid);
          if (remoteWish.length > 0) {
            setWishlistIds((prev) => Array.from(new Set([...prev, ...remoteWish])));
          }
        } catch (err) {
          console.warn('User profile sync skipped:', err);
        }
      } else {
        setUserProfile(null);
      }
    });
    return unsub;
  }, []);

  const isAdmin = useMemo(
    () => isAdminUser(user?.email, user?.emailVerified),
    [user?.email, user?.emailVerified]
  );

  const signInGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('সফলভাবে সাইন ইন হয়েছে');
    } catch (err) {
      console.error('Sign in failed:', err);
      showToast('সাইন ইন বাতিল হয়েছে বা সম্পন্ন হয়নি');
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      showToast('সাইন আউট সম্পন্ন হয়েছে');
    } catch (err) {
      console.error(err);
    }
  }, [showToast]);

  const addToCart = useCallback(
    (product: Product, variant?: ProductVariant, qty = 1, openDrawer = true) => {
      const selected = variant || product.variants[0];
      const key = `${product.id}::${selected?.id || 'std'}`;
      const price = selected ? selected.price : product.price;
      const oldPrice = selected?.oldPrice ?? product.oldPrice;

      setCart((prev) => {
        const existing = prev.find((it) => it.key === key);
        if (existing) {
          return prev.map((it) =>
            it.key === key ? { ...it, quantity: it.quantity + qty } : it
          );
        }
        return [
          ...prev,
          {
            key,
            type: 'product',
            productId: product.id,
            variantId: selected?.id,
            variantLabel: selected?.label || 'Standard',
            nameBn: product.nameBn,
            nameEn: product.nameEn,
            price,
            oldPrice,
            image: product.images[0] || '',
            quantity: qty,
          },
        ];
      });
      if (openDrawer) {
        setCartDrawerOpen(true);
      } else {
        showToast('কার্টে যোগ হয়েছে');
      }
    },
    [showToast]
  );

  const addComboToCart = useCallback(
    (combo: Combo, qty = 1, openDrawer = true) => {
      const key = `combo::${combo.id}`;
      setCart((prev) => {
        const existing = prev.find((it) => it.key === key);
        if (existing) {
          return prev.map((it) =>
            it.key === key ? { ...it, quantity: it.quantity + qty } : it
          );
        }
        return [
          ...prev,
          {
            key,
            type: 'combo',
            productId: combo.id,
            variantLabel: 'কম্বো প্যাক',
            nameBn: combo.titleBn,
            nameEn: combo.titleEn,
            price: combo.price,
            oldPrice: combo.oldPrice,
            image: combo.image,
            quantity: qty,
          },
        ];
      });
      if (openDrawer) {
        setCartDrawerOpen(true);
      } else {
        showToast('কম্বো কার্টে যোগ হয়েছে');
      }
    },
    [showToast]
  );

  const updateCartQty = useCallback((key: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((it) => it.key !== key));
      return;
    }
    setCart((prev) => prev.map((it) => (it.key === key ? { ...it, quantity: qty } : it)));
  }, []);

  const removeFromCart = useCallback((key: string) => {
    setCart((prev) => prev.filter((it) => it.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const toggleWishlist = useCallback(
    (productId: string) => {
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
        if (user) {
          void syncWishlistItem(user.uid, productId, !exists).catch((err) =>
            console.warn('Wishlist sync warning:', err)
          );
        }
        showToast(exists ? 'উইশলিস্ট থেকে সরানো হয়েছে' : 'উইশলিস্টে যোগ করা হয়েছে');
        return next;
      });
    },
    [user, showToast]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  const value: StoreContextValue = {
    theme,
    setTheme,
    toggleTheme,
    route,
    navigate,
    navigateHref,
    user,
    userProfile,
    setUserProfile,
    authReady,
    isAdmin,
    signInGoogle,
    signOutUser,
    categories,
    products,
    banners,
    combos,
    settings,
    reviews,
    infoPages,
    isFromFirestore,
    loadingCatalog,
    refreshCatalog,
    cart,
    cartCount,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    mobileMenuOpen,
    setMobileMenuOpen,
    mobileSearchOpen,
    setMobileSearchOpen,
    addToCart,
    addComboToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    wishlistIds,
    toggleWishlist,
    toast,
    showToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
