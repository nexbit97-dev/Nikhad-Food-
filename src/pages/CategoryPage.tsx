import { useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { formatBdt } from '../lib/format';

interface CategoryPageProps {
  mode: 'category' | 'offers' | 'search';
  slug?: string;
  initialSubcategory?: string;
  searchQuery?: string;
}

type SortKey = 'default' | 'price_asc' | 'price_desc' | 'name';

export function CategoryPage({
  mode,
  slug = '',
  initialSubcategory,
  searchQuery = '',
}: CategoryPageProps) {
  const { categories, products, navigate } = useStore();
  const [selectedSub, setSelectedSub] = useState<string>(initialSubcategory || 'all');
  const [maxPrice, setMaxPrice] = useState<number>(3000);
  const [sortBy, setSortBy] = useState<SortKey>('default');

  const category = useMemo(
    () => categories.find((c) => c.slug === slug),
    [categories, slug]
  );

  const activeSub =
    initialSubcategory && selectedSub === 'all' ? initialSubcategory : selectedSub;

  const filtered = useMemo(() => {
    let list = [...products];
    if (mode === 'category') {
      list = list.filter((p) => p.categorySlug === slug);
      if (activeSub && activeSub !== 'all') {
        list = list.filter((p) => p.subcategory === activeSub);
      }
    } else if (mode === 'offers') {
      list = list.filter((p) => p.isOffer || (p.oldPrice && p.oldPrice > p.price));
    } else if (mode === 'search') {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.nameBn.toLowerCase().includes(q) ||
          p.nameEn.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.categorySlug.toLowerCase().includes(q) ||
          p.subcategory.toLowerCase().includes(q)
      );
    }

    list = list.filter((p) => p.price <= maxPrice);

    if (sortBy === 'price_asc') list.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price_desc') list.sort((a, b) => b.price - a.price);
    else if (sortBy === 'name') list.sort((a, b) => a.nameBn.localeCompare(b.nameBn));

    return list;
  }, [products, mode, slug, activeSub, searchQuery, maxPrice, sortBy]);

  const title =
    mode === 'offers'
      ? 'অফার জোন (Offer Zone)'
      : mode === 'search'
      ? `সার্চ ফলাফল: “${searchQuery}”`
      : category?.nameBn || slug;

  const subcategories = category?.subcategories || [];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-6 lg:py-8">
      <nav className="text-xs text-slate-500 mb-3 flex items-center gap-1.5">
        <button onClick={() => navigate({ page: 'home' })} className="hover:text-brand">
          হোম
        </button>
        <span>/</span>
        <span className="text-slate-800 font-medium">{title}</span>
      </nav>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            মোট {filtered.length}টি পণ্য পাওয়া গেছে
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="sort-select" className="text-xs font-medium text-slate-600">
            সাজান:
          </label>
          <select
            id="sort-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-brand"
          >
            <option value="default">ডিফল্ট</option>
            <option value="price_asc">দাম: কম থেকে বেশি</option>
            <option value="price_desc">দাম: বেশি থেকে কম</option>
            <option value="name">নাম অনুযায়ী</option>
          </select>
        </div>
      </div>

      {/* Filters Row */}
      <div className="py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 flex items-center gap-1 mr-1">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            ফিল্টার:
          </span>
          {mode === 'category' && subcategories.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedSub('all');
                  navigate({ page: 'category', slug });
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeSub === 'all'
                    ? 'bg-brand text-white'
                    : 'bg-[#F4F7F4] text-slate-700 hover:bg-[#E5EEE7]'
                }`}
              >
                সবগুলো
              </button>
              {subcategories.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSelectedSub(sub)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    activeSub === sub
                      ? 'bg-brand text-white'
                      : 'bg-[#F4F7F4] text-slate-700 hover:bg-[#E5EEE7]'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </>
          )}
        </div>

        <div className="flex items-center gap-3 w-full md:w-72">
          <label htmlFor="price-range" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            সর্বোচ্চ মূল্য:
          </label>
          <input
            id="price-range"
            type="range"
            min={100}
            max={3000}
            step={50}
            value={maxPrice}
            onChange={(e) => setMaxPrice(Number(e.target.value))}
            className="flex-1 accent-brand"
          />
          <span className="text-xs font-bold text-brand tabular-nums w-14 text-right">
            {formatBdt(maxPrice)}
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-slate-200 rounded-2xl p-12 text-center bg-[#F8FAF8]">
          <p className="text-base font-semibold text-slate-800">কোনো পণ্য পাওয়া যায়নি</p>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            ফিল্টার বা সর্বোচ্চ মূল্য পরিবর্তন করে আবার চেষ্টা করুন।
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedSub('all');
              setMaxPrice(3000);
              setSortBy('default');
            }}
            className="px-5 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark"
          >
            ফিল্টার রিসেট করুন
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
