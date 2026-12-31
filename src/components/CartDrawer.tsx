import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { formatBdt } from '../lib/format';
import { SafeImage } from './SafeImage';

export function CartDrawer() {
  const {
    cart,
    cartCount,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQty,
    removeFromCart,
    navigate,
  } = useStore();

  if (!cartDrawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="শপিং কার্ট">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={() => setCartDrawerOpen(false)}
      />

      <aside className="relative w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-brand" />
            <h2 className="text-lg font-bold text-slate-900">
              আপনার কার্ট <span className="text-sm font-medium text-slate-500 tabular-nums">({cartCount})</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="কার্ট বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {cart.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#EFF6F1] text-brand flex items-center justify-center mb-4">
              <ShoppingBag className="w-8 h-8" strokeWidth={1.6} />
            </div>
            <p className="text-base font-semibold text-slate-900 mb-1">আপনার কার্ট খালি</p>
            <p className="text-sm text-slate-500 mb-6">
              পছন্দের অর্গানিক পণ্য বেছে নিয়ে কার্টে যোগ করুন।
            </p>
            <button
              type="button"
              onClick={() => {
                setCartDrawerOpen(false);
                navigate({ page: 'home' });
              }}
              className="px-6 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark transition-colors"
            >
              কেনাকাটা শুরু করুন
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-5">
              {cart.map((item) => (
                <div key={item.key} className="py-4 flex gap-3.5">
                  <SafeImage
                    src={item.image}
                    alt={item.nameBn}
                    className="w-20 h-20 rounded-xl object-cover shrink-0 border border-slate-100"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 line-clamp-2 leading-snug">
                        {item.nameBn}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.key)}
                        aria-label="পণ্য সরান"
                        className="p-1 text-slate-400 hover:text-rose-600 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {item.variantLabel && (
                      <p className="text-xs text-slate-500 mt-0.5">{item.variantLabel}</p>
                    )}
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center border border-slate-200 rounded-lg">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.key, item.quantity - 1)}
                          aria-label="পরিমাণ কমান"
                          className="w-8 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-50 rounded-l-lg"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.key, item.quantity + 1)}
                          aria-label="পরিমাণ বাড়ান"
                          className="w-8 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-50 rounded-r-lg"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-sm font-bold text-brand tabular-nums">
                        {formatBdt(item.price * item.quantity)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-5 border-t border-slate-200 bg-[#F8FAF8] space-y-3 pb-safe">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600">মোট (সাবটোটাল)</span>
                <span className="text-lg font-bold text-slate-900 tabular-nums">
                  {formatBdt(cartSubtotal)}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                ডেলিভারি চার্জ ও কুপন চেকআউট পেজে যুক্ত হবে।
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCartDrawerOpen(false);
                    navigate({ page: 'cart' });
                  }}
                  className="h-11 rounded-xl border border-brand text-brand text-sm font-semibold hover:bg-[#EFF6F1] transition-colors"
                >
                  কার্ট দেখুন
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCartDrawerOpen(false);
                    navigate({ page: 'checkout' });
                  }}
                  className="h-11 rounded-xl bg-accent text-white text-sm font-semibold hover:bg-accent-dark transition-colors"
                >
                  চেকআউট করুন
                </button>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
