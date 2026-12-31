import { Heart, ShoppingCart } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { INFO_PAGES, InfoPageData } from '../data/infoPages';
import { formatBdt, getDiscountPercent } from '../lib/format';

export function WishlistPage() {
  const { products, wishlistIds, navigate } = useStore();
  const wished = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-6 lg:py-8">
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-6">
        আমার উইশলিস্ট ({wished.length})
      </h1>
      {wished.length === 0 ? (
        <div className="border border-slate-200 rounded-2xl p-12 text-center bg-[#F8FAF8]">
          <Heart className="w-10 h-10 text-brand mx-auto mb-3" strokeWidth={1.6} />
          <p className="text-base font-semibold text-slate-900 mb-1">উইশলিস্টে কোনো পণ্য নেই</p>
          <p className="text-sm text-slate-500 mb-6">
            পছন্দের পণ্যের হার্ট আইকনে ক্লিক করে সংরক্ষণ করুন।
          </p>
          <button
            type="button"
            onClick={() => navigate({ page: 'home' })}
            className="h-11 px-6 rounded-xl bg-brand text-white text-sm font-semibold"
          >
            পণ্য দেখুন
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {wished.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}

export function CombosPage() {
  const { combos, addComboToCart, navigate } = useStore();
  const activeCombos = combos.filter((c) => c.active);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-6 lg:py-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
          এক্সক্লুসিভ কম্বো প্যাক (Combos)
        </h1>
        <p className="text-sm text-slate-500 mt-1">একসাথে অর্ডার করে পান বিশেষ সাশ্রয়।</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {activeCombos.map((combo) => {
          const savePct = getDiscountPercent(combo.price, combo.oldPrice);
          return (
            <article
              key={combo.id}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col"
            >
              <div className="relative aspect-[4/3] bg-[#F5F7F5]">
                <SafeImage src={combo.image} alt={combo.titleBn} className="w-full h-full object-cover" />
                {savePct > 0 && (
                  <span className="absolute top-3 left-3 px-3 py-1 rounded-md bg-accent text-white text-xs font-bold tabular-nums">
                    Save {savePct}%
                  </span>
                )}
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <h2 className="text-lg font-bold text-slate-900">{combo.titleBn}</h2>
                <p className="text-xs text-slate-500 mt-1">{combo.itemsSummary}</p>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{combo.description}</p>
                <div className="mt-4 flex items-baseline gap-2.5">
                  <span className="text-xl font-bold text-brand tabular-nums">
                    {formatBdt(combo.price)}
                  </span>
                  <span className="text-sm text-slate-400 line-through tabular-nums">
                    {formatBdt(combo.oldPrice)}
                  </span>
                </div>
                <div className="mt-auto pt-4 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => addComboToCart(combo, 1, true)}
                    className="h-10 rounded-xl border border-brand text-brand text-xs font-semibold hover:bg-[#EFF6F1] flex items-center justify-center gap-1.5"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    কার্টে যোগ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      addComboToCart(combo, 1, false);
                      navigate({ page: 'checkout' });
                    }}
                    className="h-10 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-dark"
                  >
                    এখনই কিনুন
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function InfoPage({ slug }: { slug: InfoPageData['slug'] }) {
  const { settings, infoPages } = useStore();
  const content = infoPages[slug] || INFO_PAGES[slug];

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-4 lg:px-6 py-8 lg:py-12">
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{content.titleBn}</h1>
      <p className="text-sm sm:text-base text-slate-500 mt-2 mb-8">{content.subtitleBn}</p>

      <div className="space-y-6">
        {content.sections.map((sec) => (
          <section key={sec.heading} className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="text-base sm:text-lg font-bold text-brand mb-2">{sec.heading}</h2>
            <p className="text-sm text-slate-700 leading-relaxed">{sec.body}</p>
          </section>
        ))}

        {slug === 'contact' && (
          <section className="bg-[#EFF6F1] border border-brand/15 rounded-2xl p-6 space-y-2 text-sm">
            <h2 className="text-base font-bold text-brand mb-2">যোগাযোগের তথ্য</h2>
            {settings.phone && (
              <p>
                <strong>ফোন:</strong> <span className="tabular-nums">{settings.phone}</span>
              </p>
            )}
            {settings.whatsapp && (
              <p>
                <strong>হোয়াটসঅ্যাপ:</strong> <span className="tabular-nums">+{settings.whatsapp}</span>
              </p>
            )}
            {settings.email && (
              <p>
                <strong>ইমেইল:</strong> {settings.email}
              </p>
            )}
            {settings.address && (
              <p>
                <strong>ঠিকানা:</strong> {settings.address}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
