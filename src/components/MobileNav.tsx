import {
  ChevronRight,
  Heart,
  Home,
  LayoutGrid,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  Phone,
  Search,
  Shield,
  ShoppingCart,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { buildWhatsAppUrl } from '../lib/format';
import { PWAInstallButton } from './PWAInstallButton';

export function MobileNav() {
  const {
    route,
    navigate,
    categories,
    settings,
    isAdmin,
    user,
    userProfile,
    cartCount,
    setCartDrawerOpen,
    mobileMenuOpen,
    setMobileMenuOpen,
    setMobileSearchOpen,
    theme,
    toggleTheme,
  } = useStore();

  const whatsappUrl = buildWhatsAppUrl(settings.whatsapp);
  const callUrl = `tel:${settings.phone.replace(/[^0-9+]/g, '')}`;

  return (
    <>
      {/* Slide-out Mobile Category & Links Menu Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="মোবাইল মেনু">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-[84%] max-w-xs bg-white h-full flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200 bg-brand text-white shrink-0">
              <span className="text-lg font-bold">{settings.brandName || 'নিখাঁদ ফুড'}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="মেনু বন্ধ করুন"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              <div className="p-3 space-y-1.5">
                <PWAInstallButton variant="menu" />
                <button
                  type="button"
                  onClick={() => navigate({ page: 'track-order' })}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-800 hover:bg-[#F4F7F4]"
                >
                  <MapPin className="w-4 h-4 text-brand" />
                  <span>অর্ডার ট্র্যাক করুন (Track Order)</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'wishlist' })}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-800 hover:bg-[#F4F7F4]"
                >
                  <Heart className="w-4 h-4 text-brand" />
                  <span>উইশলিস্ট (Wishlist)</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'account' })}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-800 hover:bg-[#F4F7F4]"
                >
                  {user && userProfile?.photoUrl ? (
                    <img
                      src={userProfile.photoUrl}
                      alt={userProfile.displayName || 'Profile'}
                      className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <User className="w-4 h-4 text-brand shrink-0" />
                  )}
                  <span className="truncate">
                    {user ? userProfile?.displayName || 'আমার অ্যাকাউন্ট' : 'আমার অ্যাকাউন্ট'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-800 hover:bg-[#F4F7F4]"
                >
                  <span className="flex items-center gap-3">
                    {theme === 'dark' ? (
                      <Sun className="w-4 h-4 text-accent shrink-0" />
                    ) : (
                      <Moon className="w-4 h-4 text-brand shrink-0" />
                    )}
                    <span>{theme === 'dark' ? 'লাইট মোড চালু করুন' : 'ডার্ক মোড চালু করুন'}</span>
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[#EFF6F1] text-brand">
                    {theme === 'dark' ? 'ডার্ক' : 'লাইট'}
                  </span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'admin' })}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-accent-dark bg-[#FFF4E8]"
                  >
                    <Shield className="w-4 h-4" />
                    <span>Admin Panel</span>
                  </button>
                )}
              </div>

              <div className="py-2">
                <p className="px-4 py-2 text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                  <LayoutGrid className="w-3.5 h-3.5" />
                  সকল ক্যাটাগরি
                </p>
                {categories.map((cat) => (
                  <div key={cat.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (cat.slug === 'offer-zone') navigate({ page: 'offers' });
                        else if (cat.slug === 'combos') navigate({ page: 'combos' });
                        else navigate({ page: 'category', slug: cat.slug });
                      }}
                      className="w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-[#F4F7F4]"
                    >
                      <span>{cat.nameBn}</span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                    {cat.subcategories.length > 0 && (
                      <div className="pl-7 pb-1.5 flex flex-wrap gap-1.5">
                        {cat.subcategories.map((sub) => (
                          <button
                            key={sub}
                            type="button"
                            onClick={() =>
                              navigate({ page: 'category', slug: cat.slug, subcategory: sub })
                            }
                            className="text-xs text-brand bg-[#EFF6F1] px-2.5 py-1 rounded-lg hover:bg-[#DCEBE0]"
                          >
                            {sub}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Floating WhatsApp & Call buttons */}
      <div className="fixed right-3.5 bottom-20 lg:right-6 lg:bottom-6 z-30 flex flex-col gap-2.5">
        <a
          href={callUrl}
          aria-label="কল করুন"
          className="w-11 h-11 rounded-full bg-brand text-white shadow-lg flex items-center justify-center hover:bg-brand-dark transition-transform hover:scale-105"
        >
          <Phone className="w-5 h-5" />
        </a>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="হোয়াটসঅ্যাপে যোগাযোগ করুন"
          className="w-11 h-11 rounded-full bg-[#25D366] text-white shadow-lg flex items-center justify-center hover:brightness-95 transition-transform hover:scale-105"
        >
          <MessageCircle className="w-5 h-5" />
        </a>
      </div>

      {/* Fixed Mobile Bottom Bar: Home, Menu, Cart, Search, Account */}
      <nav
        aria-label="মোবাইল ন্যাভিগেশন"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-15 items-center">
          <button
            type="button"
            onClick={() => navigate({ page: 'home' })}
            className={`flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium ${
              route.page === 'home' ? 'text-brand' : 'text-slate-600'
            }`}
          >
            <Home className="w-5 h-5 mb-0.5" />
            <span>হোম</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium text-slate-600"
          >
            <Menu className="w-5 h-5 mb-0.5" />
            <span>মেনু</span>
          </button>

          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            className="flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium text-brand relative"
          >
            <span className="relative">
              <ShoppingCart className="w-5 h-5 mb-0.5" />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              )}
            </span>
            <span>কার্ট</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileSearchOpen(true);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium text-slate-600"
          >
            <Search className="w-5 h-5 mb-0.5" />
            <span>খুঁজুন</span>
          </button>

          <button
            type="button"
            onClick={() => navigate({ page: 'account' })}
            className={`flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium px-1 ${
              route.page === 'account' ? 'text-brand' : 'text-slate-600'
            }`}
          >
            {user && userProfile?.photoUrl ? (
              <img
                src={userProfile.photoUrl}
                alt={userProfile.displayName || 'Profile'}
                className="w-5 h-5 mb-0.5 rounded-full object-cover border border-brand/30"
              />
            ) : (
              <User className="w-5 h-5 mb-0.5" />
            )}
            <span className="max-w-[68px] truncate">
              {user ? userProfile?.displayName || 'অ্যাকাউন্ট' : 'অ্যাকাউন্ট'}
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
