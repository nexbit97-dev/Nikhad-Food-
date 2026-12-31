import { Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { formatBdt } from '../lib/format';
import { SafeImage } from '../components/SafeImage';

export function CartPage() {
  const { cart, cartSubtotal, settings, updateCartQty, removeFromCart, navigate } = useStore();

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 lg:px-6 py-6 lg:py-8">
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-6">শপিং কার্ট</h1>

      {cart.length === 0 ? (
        <div className="border border-slate-200 rounded-2xl p-12 text-center bg-[#F8FAF8]">
          <ShoppingBag className="w-10 h-10 text-brand mx-auto mb-3" strokeWidth={1.6} />
          <p className="text-base font-semibold text-slate-900 mb-1">আপনার কার্টে কোনো পণ্য নেই</p>
          <p className="text-sm text-slate-500 mb-6">পছন্দের পণ্য বেছে নিয়ে কার্টে যোগ করুন।</p>
          <button
            type="button"
            onClick={() => navigate({ page: 'home' })}
            className="h-11 px-6 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark"
          >
            কেনাকাটা শুরু করুন
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
          <div className="lg:col-span-2 divide-y divide-slate-200 border border-slate-200 rounded-2xl bg-white overflow-hidden">
            {cart.map((item) => (
              <div key={item.key} className="p-4 sm:p-5 flex gap-4">
                <SafeImage
                  src={item.image}
                  alt={item.nameBn}
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover border border-slate-100 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                        {item.nameBn}
                      </h2>
                      {item.variantLabel && (
                        <p className="text-xs text-slate-500 mt-0.5">{item.variantLabel}</p>
                      )}
                      <p className="text-sm font-bold text-brand mt-1 tabular-nums">
                        {formatBdt(item.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.key)}
                      aria-label="পণ্য সরান"
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center border border-slate-200 rounded-lg">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.key, item.quantity - 1)}
                        className="w-9 h-9 flex items-center justify-center hover:bg-slate-50 rounded-l-lg"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-9 text-center text-sm font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.key, item.quantity + 1)}
                        className="w-9 h-9 flex items-center justify-center hover:bg-slate-50 rounded-r-lg"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-base font-bold text-slate-900 tabular-nums">
                      {formatBdt(item.price * item.quantity)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <aside className="bg-[#F8FAF8] border border-slate-200 rounded-2xl p-5 sm:p-6 h-fit space-y-4">
            <h2 className="text-lg font-bold text-slate-900">অর্ডার সারাংশ</h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">সাবটোটাল</span>
                <span className="font-semibold tabular-nums">{formatBdt(cartSubtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>ডেলিভারি চার্জ (ঢাকার ভেতরে)</span>
                <span className="tabular-nums">{formatBdt(settings.insideDhakaCharge)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>ডেলিভারি চার্জ (ঢাকার বাইরে)</span>
                <span className="tabular-nums">{formatBdt(settings.outsideDhakaCharge)}</span>
              </div>
            </div>
            <div className="pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => navigate({ page: 'checkout' })}
                className="w-full h-12 rounded-xl bg-accent text-white text-base font-semibold hover:bg-accent-dark transition-colors"
              >
                চেকআউটে যান
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'home' })}
                className="w-full mt-2.5 h-10 rounded-xl text-sm font-medium text-brand hover:bg-[#EFF6F1]"
              >
                আরও কেনাকাটা করুন
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
