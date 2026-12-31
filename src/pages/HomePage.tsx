import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ShoppingCart, Star } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { formatBdt, getDiscountPercent } from '../lib/format';

function HorizontalCarousel({
  children,
}: {
  children: React.ReactNode;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const scrollBy = (dir: number) => {
    scrollerRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };
  return (
    <div className="relative">
      <div
        ref={scrollerRef}
        className="flex gap-3.5 sm:gap-5 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory pb-2"
      >
        {children}
      </div>
      <button
        type="button"
        onClick={() => scrollBy(-1)}
        aria-label="বামে সরান"
        className="hidden md:flex absolute -left-4 top-[40%] -translate-y-1/2 w-10 h-10 rounded-full bg-white border border-slate-200 shadow-md items-center justify-center text-slate-700 hover:text-brand hover:border-brand"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={() => scrollBy(1)}
        aria-label="ডানে সরান"
        className="hidden md:flex absolute -right-4 top-[40%] -translate-y-1/2 w-10 h-10 rounded-full bg-white border border-slate-200 shadow-md items-center justify-center text-slate-700 hover:text-brand hover:border-brand"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
}

export function HomePage() {
  const {
    banners,
    categories,
    products,
    combos,
    reviews,
    settings,
    navigate,
    navigateHref,
    addComboToCart,
  } = useStore();

  const heroSlides = useMemo(
    () => banners.filter((b) => b.slot === 'hero' && b.active),
    [banners]
  );
  const widePromo = useMemo(
    () => banners.find((b) => b.slot === 'wide_promo' && b.active),
    [banners]
  );

  const [slideIdx, setSlideIdx] = useState(0);
  const [justForYouCount, setJustForYouCount] = useState(8);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const t = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, 6000);
    return () => window.clearInterval(t);
  }, [heroSlides.length]);

  const featuredCategories = useMemo(
    () => categories.filter((c) => c.featured),
    [categories]
  );
  const topSelling = useMemo(
    () => products.filter((p) => p.isTopSelling).slice(0, 8),
    [products]
  );
  const honeyProducts = useMemo(
    () => products.filter((p) => p.categorySlug === 'honey'),
    [products]
  );
  const dateProducts = useMemo(
    () => products.filter((p) => p.categorySlug === 'dates'),
    [products]
  );
  const activeCombos = useMemo(
    () => combos.filter((c) => c.active),
    [combos]
  );
  const cookingEssentials = useMemo(
    () => products.filter((p) => p.isCookingEssential).slice(0, 8),
    [products]
  );
  const justForYouPool = useMemo(() => {
    const flagged = products.filter((p) => p.isJustForYou);
    return flagged.length > 0 ? flagged : products;
  }, [products]);
  const visibleJustForYou = justForYouPool.slice(0, justForYouCount);

  const currentHero = heroSlides[slideIdx % Math.max(1, heroSlides.length)];

  return (
    <div className="space-y-12 lg:space-y-16">
      {/* 1. Hero Banner Slider */}
      {settings.showHero !== false && currentHero && (
        <section aria-label="প্রধান ব্যানার" className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 pt-3 lg:pt-5">
          <div className="relative rounded-2xl lg:rounded-3xl overflow-hidden border border-slate-200/70 bg-[#F4F6F4] min-h-[270px] sm:min-h-[360px] lg:min-h-[430px] flex items-center">
            <SafeImage
              src={currentHero.image}
              alt={currentHero.titleBn}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#0B2E19]/88 via-[#0B2E19]/62 to-[#0B2E19]/15"
              aria-hidden="true"
            />

            <div className="relative z-10 max-w-xl p-6 sm:p-10 lg:p-14 text-white">
              <h1
                className="text-2xl sm:text-4xl lg:text-[42px] font-bold leading-tight tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                {currentHero.titleBn}
              </h1>
              <p className="mt-3 text-sm sm:text-base text-white/90 leading-relaxed max-w-md">
                {currentHero.subtitleBn}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigateHref(currentHero.ctaLink)}
                  className="h-11 sm:h-12 px-6 sm:px-7 rounded-xl bg-accent text-white text-sm sm:text-base font-semibold hover:bg-accent-dark transition-colors shadow-sm"
                >
                  {currentHero.ctaLabel}
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'offers' })}
                  className="h-11 sm:h-12 px-5 rounded-xl bg-white/15 backdrop-blur-sm border border-white/30 text-white text-sm font-semibold hover:bg-white/25 transition-colors"
                >
                  অফার জোন
                </button>
              </div>
            </div>

            {heroSlides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setSlideIdx((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                  }
                  aria-label="আগের ব্যানার"
                  className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 text-brand items-center justify-center hover:bg-white transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % heroSlides.length)}
                  aria-label="পরের ব্যানার"
                  className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 text-brand items-center justify-center hover:bg-white transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                <div className="absolute bottom-4 left-6 sm:left-10 lg:left-14 flex items-center gap-2 z-10">
                  {heroSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setSlideIdx(idx)}
                      aria-label={`স্লাইড ${idx + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === slideIdx ? 'w-7 bg-accent' : 'w-2 bg-white/60 hover:bg-white'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* 2. Featured Categories (swipeable on mobile) */}
      {settings.showCategories !== false && (
      <section className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
        <div className="flex items-end justify-between mb-5">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            {settings.categoriesTitle || 'জনপ্রিয় ক্যাটাগরি'}
          </h2>
          <button
            type="button"
            onClick={() => navigate({ page: 'category', slug: 'honey' })}
            className="text-sm font-semibold text-brand hover:underline whitespace-nowrap"
          >
            সব দেখুন
          </button>
        </div>

        <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 lg:grid lg:grid-cols-6">
          {featuredCategories.slice(0, 6).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                if (cat.slug === 'offer-zone') navigate({ page: 'offers' });
                else if (cat.slug === 'combos') navigate({ page: 'combos' });
                else navigate({ page: 'category', slug: cat.slug });
              }}
              className="group snap-start shrink-0 w-[132px] sm:w-[160px] lg:w-auto text-center"
            >
              <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200/80 bg-[#F5F7F5] mb-2">
                <SafeImage
                  src={cat.image}
                  alt={cat.nameBn}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <p className="text-sm font-semibold text-slate-800 group-hover:text-brand truncate">
                {cat.nameBn.replace(/\s*\(.*?\)/g, '')}
              </p>
              <p className="text-xs text-slate-500 truncate">{cat.nameEn}</p>
            </button>
          ))}
        </div>
      </section>
      )}

      {/* 3. Top Selling Products */}
      {settings.showTopSelling !== false && topSelling.length > 0 && (
      <section className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
        <div className="flex items-end justify-between mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              {settings.topSellingTitle || 'সর্বাধিক বিক্রিত পণ্য'}
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">Top Selling Products</p>
          </div>
          <button
            type="button"
            onClick={() => navigate({ page: 'offers' })}
            className="text-sm font-semibold text-brand hover:underline whitespace-nowrap"
          >
            সব অফার দেখুন
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {topSelling.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>
      )}

      {/* 4. Natural Honey Carousel + View All */}
      {settings.showHoney !== false && honeyProducts.length > 0 && (
        <section className="bg-[#F8FAF8] border-y border-slate-200/70 py-10 lg:py-12">
          <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
            <div className="flex items-end justify-between mb-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {settings.honeyTitle || 'খাঁটি প্রাকৃতিক মধু'}
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Sundarban · Black Seed · Lychee Flower
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate({ page: 'category', slug: 'honey' })}
                className="text-sm font-semibold text-brand hover:underline whitespace-nowrap"
              >
                সব দেখুন
              </button>
            </div>

            <HorizontalCarousel>
              {honeyProducts.map((product) => (
                <div
                  key={product.id}
                  className="snap-start shrink-0 w-[220px] sm:w-[260px] lg:w-[280px]"
                >
                  <ProductCard product={product} />
                </div>
              ))}
            </HorizontalCarousel>
          </div>
        </section>
      )}

      {/* 5. Exclusive Combo Deals */}
      {settings.showCombos !== false && activeCombos.length > 0 && (
        <section className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
          <div className="flex items-end justify-between mb-5">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                {settings.combosTitle || 'এক্সক্লুসিভ কম্বো ডিলস'}
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">একসাথে কিনুন, বেশি সাশ্রয় করুন</p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ page: 'combos' })}
              className="text-sm font-semibold text-brand hover:underline whitespace-nowrap"
            >
              সব কম্বো দেখুন
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {activeCombos.map((combo) => {
              const savePct = getDiscountPercent(combo.price, combo.oldPrice);
              return (
                <article
                  key={combo.id}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:shadow-md transition-shadow"
                >
                  <div className="relative aspect-[4/3] bg-[#F5F7F5]">
                    <SafeImage
                      src={combo.image}
                      alt={combo.titleBn}
                      className="w-full h-full object-cover"
                    />
                    {savePct > 0 && (
                      <span className="absolute top-3 left-3 px-3 py-1 rounded-md bg-accent text-white text-xs font-bold tabular-nums">
                        Save {savePct}%
                      </span>
                    )}
                  </div>
                  <div className="p-5 flex-1 flex flex-col">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      {combo.titleBn}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">{combo.itemsSummary}</p>
                    <div className="mt-3 flex items-baseline gap-2.5">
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
                        className="h-10 rounded-xl border border-brand text-brand text-xs font-semibold hover:bg-[#EFF6F1] transition-colors flex items-center justify-center gap-1.5"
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
                        className="h-10 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-dark transition-colors"
                      >
                        এখনই কিনুন
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. Premium Dates Carousel */}
      {settings.showDates !== false && dateProducts.length > 0 && (
        <section className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
          <div className="flex items-end justify-between mb-5">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                {settings.datesTitle || 'প্রিমিয়াম খেজুর সংগ্রহ'}
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">Ajwa · Medjool · Sukkari</p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ page: 'category', slug: 'dates' })}
              className="text-sm font-semibold text-brand hover:underline whitespace-nowrap"
            >
              সব দেখুন
            </button>
          </div>

          <HorizontalCarousel>
            {dateProducts.map((product) => (
              <div
                key={product.id}
                className="snap-start shrink-0 w-[220px] sm:w-[260px] lg:w-[280px]"
              >
                <ProductCard product={product} />
              </div>
            ))}
          </HorizontalCarousel>
        </section>
      )}

      {/* 7. Wide Promo Banner */}
      {settings.showWidePromo !== false && widePromo && (
        <section className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
          <div className="relative rounded-2xl lg:rounded-3xl overflow-hidden border border-slate-200 min-h-[210px] sm:min-h-[240px] flex items-center bg-brand">
            <SafeImage
              src={widePromo.image}
              alt={widePromo.titleBn}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-brand-dark/92 via-brand-dark/75 to-brand-dark/30" />
            <div className="relative z-10 p-6 sm:p-10 lg:p-12 max-w-xl text-white">
              <h2
                className="text-2xl sm:text-3xl font-bold leading-snug"
                style={{ textWrap: 'balance' }}
              >
                {widePromo.titleBn}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-white/85">
                {widePromo.subtitleBn}
              </p>
              <button
                type="button"
                onClick={() => navigateHref(widePromo.ctaLink)}
                className="mt-5 h-11 px-6 rounded-xl bg-accent text-white text-sm font-semibold hover:bg-accent-dark transition-colors"
              >
                {widePromo.ctaLabel}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 8. Cooking Essentials */}
      {settings.showCooking !== false && cookingEssentials.length > 0 && (
        <section className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
          <div className="flex items-end justify-between mb-5">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                {settings.cookingTitle || 'রান্নার প্রয়োজনীয় উপাদান'}
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Cooking Essentials — তেল, ঘি, গুড়, মসলা, চাল ও ডাল
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ page: 'category', slug: 'spices' })}
              className="text-sm font-semibold text-brand hover:underline whitespace-nowrap"
            >
              সব দেখুন
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {cookingEssentials.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* 9. Just For You grid with Load more */}
      {settings.showJustForYou !== false && (
      <section className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
        <div className="mb-5">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            {settings.justForYouTitle || 'আপনার জন্য বাছাইকৃত'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">Just For You</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {visibleJustForYou.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        {justForYouCount < justForYouPool.length && (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={() => setJustForYouCount((prev) => prev + 8)}
              className="h-11 px-8 rounded-xl border border-brand text-brand text-sm font-semibold hover:bg-[#EFF6F1] transition-colors"
            >
              আরও পণ্য দেখুন (Load more)
            </button>
          </div>
        )}
      </section>
      )}

      {/* 10. Customer Reviews — strictly hidden until real reviews are added */}
      {settings.showReviews !== false && reviews.length > 0 && (
        <section className="bg-[#F8FAF8] border-y border-slate-200/70 py-10 lg:py-12">
          <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
            <div className="mb-6">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                {settings.reviewsTitle || 'গ্রাহকদের মতামত'}
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">যাচাইকৃত ক্রেতাদের প্রকৃত রিভিউ</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {reviews.slice(0, 6).map((rev) => (
                <article
                  key={rev.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5"
                >
                  <div className="flex items-center gap-0.5 text-accent">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-4 h-4 ${i < rev.rating ? 'fill-current' : 'text-slate-200'}`}
                      />
                    ))}
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">{rev.comment}</p>
                  <div className="pt-1 text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">{rev.authorName}</span>
                    <span className="mx-1.5">·</span>
                    <span>{rev.productName}</span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
