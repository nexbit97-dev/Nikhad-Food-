import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Heart,
  Leaf,
  MapPin,
  Menu,
  Moon,
  Search,
  ShoppingCart,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { formatBdt } from '../lib/format';
import { SafeImage } from './SafeImage';
import { PWAInstallButton } from './PWAInstallButton';

export function Header() {
  const {
    categories,
    products,
    settings,
    navigate,
    user,
    userProfile,
    isAdmin,
    cartCount,
    wishlistIds,
    setCartDrawerOpen,
    setMobileMenuOpen,
    mobileSearchOpen,
    setMobileSearchOpen,
    theme,
    toggleTheme,
  } = useStore();

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [openDropdownSlug, setOpenDropdownSlug] = useState<string | null>(null);
  const blurTimer = useRef<number | null>(null);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return [];
    return products
      .filter(
        (p) =>
          p.nameBn.toLowerCase().includes(q) ||
          p.nameEn.toLowerCase().includes(q) ||
          p.categorySlug.toLowerCase().includes(q) ||
          p.subcategory.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [query, products]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchFocused(false);
    setMobileSearchOpen(false);
    navigate({ page: 'search', query: trimmed });
  };

  const handleCategoryClick = (slug: string) => {
    setOpenDropdownSlug(null);
    if (slug === 'offer-zone') {
      navigate({ page: 'offers' });
    } else if (slug === 'combos') {
      navigate({ page: 'combos' });
    } else {
      navigate({ page: 'category', slug });
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200/90 shadow-xs">
      {/* Slim optional notice bar — desktop only to preserve mobile sticky cap */}
      {settings.announcement && (
        <div className="hidden md:block bg-brand text-white text-xs py-1.5">
          <div className="max-w-7xl mx-auto px-4 lg:px-6 flex items-center justify-between gap-4">
            <span className="truncate">{settings.announcement}</span>
            <div className="flex items-center gap-4 shrink-0">
              <PWAInstallButton variant="topbar" />
              {isAdmin && (
                <button
                  onClick={() => navigate({ page: 'admin' })}
                  className="font-semibold text-accent hover:underline whitespace-nowrap"
                >
                  Admin Panel
                </button>
              )}
              <span className="tabular-nums whitespace-nowrap opacity-90">{settings.phone}</span>
            </div>
          </div>
        </div>
      )}

      {/* Main header row */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
        <div className="flex items-center justify-between gap-3 lg:gap-6 h-14 lg:h-[72px]">
          {/* Left: mobile menu + brand logo */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="মেনু খুলুন"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-slate-800 hover:bg-slate-100 transition-colors"
            >
              <Menu className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'home' })}
              className="flex items-center gap-2 text-brand whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg"
            >
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.brandName || 'নিখাঁদ ফুড'}
                  className="w-8 h-8 lg:w-9 lg:h-9 rounded-xl object-cover shrink-0"
                />
              ) : (
                <span className="w-8 h-8 lg:w-9 lg:h-9 rounded-xl bg-brand text-white flex items-center justify-center shrink-0">
                  <Leaf className="w-4 h-4 lg:w-5 lg:h-5" strokeWidth={2} />
                </span>
              )}
              <span className="text-lg lg:text-2xl font-bold tracking-tight">
                {settings.brandName || 'নিখাঁদ ফুড'}
              </span>
            </button>
          </div>

          {/* Center: large desktop search bar */}
          <div className="hidden lg:block flex-1 max-w-2xl relative">
            <form onSubmit={handleSearchSubmit} className="relative">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => {
                  if (blurTimer.current) window.clearTimeout(blurTimer.current);
                  setSearchFocused(true);
                }}
                onBlur={() => {
                  blurTimer.current = window.setTimeout(() => setSearchFocused(false), 180);
                }}
                placeholder="পণ্য খুঁজুন... (যেমন: সুন্দরবনের মধু, ঘি, আজওয়া খেজুর, সরিষার তেল)"
                className="w-full h-11 pl-4 pr-12 rounded-xl bg-[#F4F7F4] border border-slate-200 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:bg-white focus:border-brand focus:ring-2 focus:ring-brand/15 transition-all"
              />
              <button
                type="submit"
                aria-label="খুঁজুন"
                className="absolute right-1.5 top-1.5 h-8 w-9 rounded-lg bg-brand text-white flex items-center justify-center hover:bg-brand-dark transition-colors"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            {searchFocused && query.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-[calc(100%+6px)] bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden z-50">
                {suggestions.length === 0 ? (
                  <div className="p-4 text-sm text-slate-500 text-center">
                    “{query}” এর জন্য কোনো পণ্য পাওয়া যায়নি।
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {suggestions.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onMouseDown={() => {
                          setSearchFocused(false);
                          navigate({ page: 'product', id: p.id });
                        }}
                        className="w-full flex items-center gap-3 p-3 text-left hover:bg-[#F4F7F4] transition-colors"
                      >
                        <SafeImage
                          src={p.images[0]}
                          alt={p.nameBn}
                          className="w-11 h-11 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 truncate">{p.nameBn}</p>
                          <p className="text-xs text-slate-500">{p.categorySlug}</p>
                        </div>
                        <span className="text-sm font-bold text-brand tabular-nums shrink-0">
                          {formatBdt(p.price)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: desktop actions + mobile search/cart */}
          <div className="flex items-center gap-1 sm:gap-2 lg:gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen(!mobileSearchOpen)}
              aria-label="পণ্য খুঁজুন"
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-800 hover:bg-slate-100 transition-colors"
            >
              {mobileSearchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => navigate({ page: 'track-order' })}
              className="hidden lg:flex items-center gap-1.5 px-2 py-2 rounded-lg text-sm font-medium text-slate-700 hover:text-brand hover:bg-[#F4F7F4] transition-colors whitespace-nowrap"
            >
              <MapPin className="w-4 h-4" />
              <span>Track Order</span>
            </button>

            <button
              type="button"
              onClick={() => navigate({ page: 'account' })}
              className="hidden lg:flex items-center gap-1.5 px-2 py-2 rounded-lg text-sm font-medium text-slate-700 hover:text-brand hover:bg-[#F4F7F4] transition-colors whitespace-nowrap"
            >
              {user && userProfile?.photoUrl ? (
                <img
                  src={userProfile.photoUrl}
                  alt={userProfile.displayName || 'Profile'}
                  className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <User className="w-4 h-4" />
              )}
              <span className="max-w-[100px] truncate">
                {user ? userProfile?.displayName || 'অ্যাকাউন্ট' : 'Sign In'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate({ page: 'wishlist' })}
              aria-label="উইশলিস্ট"
              className="hidden lg:flex items-center gap-1.5 px-2 py-2 rounded-lg text-sm font-medium text-slate-700 hover:text-brand hover:bg-[#F4F7F4] transition-colors whitespace-nowrap relative"
            >
              <Heart className="w-4 h-4" />
              <span>Wishlist</span>
              {wishlistIds.length > 0 && (
                <span className="ml-0.5 text-xs font-bold text-accent tabular-nums">
                  ({wishlistIds.length})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'লাইট মোড চালু করুন' : 'ডার্ক মোড চালু করুন'}
              title={theme === 'dark' ? 'লাইট মোড' : 'ডার্ক মোড'}
              className="min-h-[44px] min-w-[44px] lg:min-h-[40px] lg:min-w-[40px] flex items-center justify-center rounded-xl text-slate-700 hover:text-brand hover:bg-[#F4F7F4] transition-colors shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-5 h-5 text-accent" />
              ) : (
                <Moon className="w-5 h-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label="কার্ট খুলুন"
              className="min-h-[44px] flex items-center gap-2 px-3 lg:px-4 rounded-xl bg-[#EFF6F1] text-brand hover:bg-[#E1EEE5] transition-colors font-semibold text-sm whitespace-nowrap relative"
            >
              <ShoppingCart className="w-5 h-5" />
              <span className="hidden sm:inline">কার্ট</span>
              <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-accent text-white text-xs font-bold flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile expandable search panel */}
        {mobileSearchOpen && (
          <div className="lg:hidden pb-3">
            <form onSubmit={handleSearchSubmit} className="relative">
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="পণ্য খুঁজুন (মধু, ঘি, খেজুর, মসলা)..."
                className="w-full h-11 pl-4 pr-12 rounded-xl bg-[#F4F7F4] border border-slate-200 text-sm focus:outline-none focus:bg-white focus:border-brand"
              />
              <button
                type="submit"
                aria-label="খুঁজুন"
                className="absolute right-1.5 top-1.5 h-8 w-9 rounded-lg bg-brand text-white flex items-center justify-center"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>
            {suggestions.length > 0 && (
              <div className="mt-2 border border-slate-200 rounded-xl bg-white divide-y divide-slate-100 max-h-64 overflow-y-auto shadow-lg">
                {suggestions.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setMobileSearchOpen(false);
                      navigate({ page: 'product', id: p.id });
                    }}
                    className="w-full flex items-center gap-3 p-2.5 text-left"
                  >
                    <SafeImage
                      src={p.images[0]}
                      alt={p.nameBn}
                      className="w-10 h-10 rounded-lg object-cover shrink-0"
                    />
                    <span className="text-sm font-medium text-slate-900 truncate flex-1">
                      {p.nameBn}
                    </span>
                    <span className="text-sm font-bold text-brand tabular-nums">
                      {formatBdt(p.price)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Desktop Category Menu with Dropdown Subcategories */}
      <nav
        aria-label="পণ্যের ক্যাটাগরি"
        className="hidden lg:block border-t border-slate-100 bg-white"
        onMouseLeave={() => setOpenDropdownSlug(null)}
      >
        <div className="max-w-7xl mx-auto px-6 flex items-center gap-1 overflow-visible">
          {categories.map((cat) => {
            const hasSubs = cat.subcategories && cat.subcategories.length > 0;
            const isOffer = cat.slug === 'offer-zone';
            return (
              <div
                key={cat.id}
                className="relative"
                onMouseEnter={() => hasSubs && setOpenDropdownSlug(cat.slug)}
              >
                <button
                  type="button"
                  onClick={() => handleCategoryClick(cat.slug)}
                  className={`flex items-center gap-1 px-2.5 py-2.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors hover:text-brand ${
                    isOffer ? 'text-accent-dark font-semibold' : 'text-slate-700'
                  }`}
                >
                  <span>{cat.nameBn.replace(/\s*\(.*?\)/g, '')}</span>
                  {hasSubs && <ChevronDown className="w-3.5 h-3.5 opacity-60" />}
                </button>

                {hasSubs && openDropdownSlug === cat.slug && (
                  <div className="absolute left-0 top-full min-w-[190px] bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50">
                    <button
                      type="button"
                      onClick={() => handleCategoryClick(cat.slug)}
                      className="w-full text-left px-4 py-2 text-sm font-semibold text-brand hover:bg-[#EFF6F1]"
                    >
                      সব {cat.nameBn.replace(/\s*\(.*?\)/g, '')}
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    {cat.subcategories.map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => {
                          setOpenDropdownSlug(null);
                          navigate({ page: 'category', slug: cat.slug, subcategory: sub });
                        }}
                        className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-[#F4F7F4] hover:text-brand"
                      >
                        {sub}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
