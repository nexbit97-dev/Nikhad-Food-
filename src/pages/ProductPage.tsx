import React, { useMemo, useState } from 'react';
import { Heart, Minus, Plus, ShoppingCart, Star, Trash2 } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { formatBdt, formatOrderDate, getDiscountPercent } from '../lib/format';
import { sendEmailVerification } from 'firebase/auth';
import { deleteReviewDoc, submitProductReview } from '../lib/storeService';

export function ProductPage({ productId }: { productId: string }) {
  const {
    products,
    reviews,
    refreshCatalog,
    navigate,
    addToCart,
    wishlistIds,
    toggleWishlist,
    user,
    userProfile,
    isAdmin,
    signInGoogle,
    showToast,
  } = useStore();

  const product = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId]
  );

  const [imgIdx, setImgIdx] = useState(0);
  const [variantIdx, setVariantIdx] = useState(0);
  const [qty, setQty] = useState(1);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const productReviews = useMemo(
    () => reviews.filter((r) => r.productId === productId),
    [reviews, productId]
  );

  const related = useMemo(() => {
    if (!product) return [];
    return products
      .filter((p) => p.categorySlug === product.categorySlug && p.id !== product.id)
      .slice(0, 4);
  }, [products, product]);

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-slate-900 mb-2">পণ্যটি পাওয়া যায়নি</h1>
        <button
          onClick={() => navigate({ page: 'home' })}
          className="mt-4 px-6 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold"
        >
          হোম পেজে ফিরে যান
        </button>
      </div>
    );
  }

  const selectedVariant = product.variants[variantIdx] || product.variants[0];
  const displayPrice = selectedVariant ? selectedVariant.price : product.price;
  const displayOldPrice = selectedVariant?.oldPrice ?? product.oldPrice;
  const displayStock = selectedVariant ? selectedVariant.stock : product.stock;
  const savePct = getDiscountPercent(displayPrice, displayOldPrice);
  const isWished = wishlistIds.includes(product.id);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInGoogle();
      return;
    }
    if (!user.emailVerified) {
      showToast('রিভিউ দিতে আগে আপনার ইমেইল ভেরিফাই করুন।');
      return;
    }
    if (comment.trim().length < 3) {
      showToast('অনুগ্রহ করে অন্তত ৩ অক্ষরের একটি রিভিউ লিখুন');
      return;
    }
    setSubmittingReview(true);
    try {
      await submitProductReview({
        productId: product.id,
        productName: product.nameBn,
        authorName: userProfile?.displayName || user.displayName || 'গ্রাহক',
        rating,
        comment: comment.trim(),
      });
      setComment('');
      setRating(5);
      await refreshCatalog();
      showToast('আপনার রিভিউ যুক্ত হয়েছে!');
    } catch (err) {
      console.error(err);
      showToast('রিভিউ জমা দিতে সমস্যা হয়েছে।');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-6 lg:py-8">
      <nav className="text-xs text-slate-500 mb-5 flex items-center gap-1.5 flex-wrap">
        <button onClick={() => navigate({ page: 'home' })} className="hover:text-brand">
          হোম
        </button>
        <span>/</span>
        <button
          onClick={() => navigate({ page: 'category', slug: product.categorySlug })}
          className="hover:text-brand"
        >
          {product.categorySlug}
        </button>
        <span>/</span>
        <span className="text-slate-800 font-medium">{product.nameBn}</span>
      </nav>

      {/* Main PDP Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
        {/* Gallery */}
        <div className="space-y-3">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200 bg-[#F5F7F5]">
            <SafeImage
              src={product.images[imgIdx] || product.images[0]}
              alt={product.nameBn}
              className="w-full h-full object-cover"
            />
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {product.images.map((img, i) => (
                <button
                  key={`${img}-${i}`}
                  type="button"
                  onClick={() => setImgIdx(i)}
                  className={`w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 ${
                    i === imgIdx ? 'border-brand' : 'border-slate-200'
                  }`}
                >
                  <SafeImage src={img} alt={`${product.nameBn} ${i + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Purchase Module */}
        <div className="space-y-5 lg:sticky lg:top-28">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
              <span>{product.nameEn}</span>
              {product.badge !== 'none' && (
                <>
                  <span>·</span>
                  <span className="font-semibold text-brand">{product.badge}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-snug">
              {product.nameBn}
            </h1>
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-bold text-brand tabular-nums">
              {formatBdt(displayPrice)}
            </span>
            {displayOldPrice && displayOldPrice > displayPrice && (
              <span className="text-lg text-slate-400 line-through tabular-nums">
                {formatBdt(displayOldPrice)}
              </span>
            )}
            {savePct > 0 && (
              <span className="px-2.5 py-0.5 rounded-md bg-accent text-white text-xs font-bold tabular-nums">
                Save {savePct}%
              </span>
            )}
          </div>

          <p className="text-sm font-medium text-slate-600 tabular-nums">
            স্টক অবস্থা:{' '}
            <span className={displayStock > 0 ? 'text-brand font-semibold' : 'text-rose-600 font-semibold'}>
              {displayStock > 0 ? `স্টকে আছে (${displayStock})` : 'স্টক শেষ'}
            </span>
          </p>

          {/* Weight Variants */}
          {product.variants.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-slate-800">ওজন / প্যাক নির্বাচন করুন</p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v, i) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVariantIdx(i)}
                    className={`px-4 py-2 rounded-xl border text-sm font-semibold transition-colors ${
                      i === variantIdx
                        ? 'border-brand bg-[#EFF6F1] text-brand'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {v.label} — <span className="tabular-nums">{formatBdt(v.price)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity + Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <div className="flex items-center border border-slate-200 rounded-xl h-12 bg-white">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="পরিমাণ কমান"
                className="w-11 h-full flex items-center justify-center text-slate-700 hover:bg-slate-50 rounded-l-xl"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center font-bold tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                aria-label="পরিমাণ বাড়ান"
                className="w-11 h-full flex items-center justify-center text-slate-700 hover:bg-slate-50 rounded-r-xl"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={displayStock <= 0}
              onClick={() => addToCart(product, selectedVariant, qty, true)}
              className="flex-1 min-w-[140px] h-12 px-5 rounded-xl border border-brand text-brand text-sm font-semibold hover:bg-[#EFF6F1] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
            >
              <ShoppingCart className="w-4 h-4" />
              কার্টে যোগ করুন
            </button>

            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label="উইশলিস্ট"
              className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-colors ${
                isWished
                  ? 'border-rose-500 bg-rose-50 text-rose-600'
                  : 'border-slate-200 text-slate-600 hover:text-rose-500'
              }`}
            >
              <Heart className={`w-5 h-5 ${isWished ? 'fill-current' : ''}`} />
            </button>
          </div>

          <button
            type="button"
            disabled={displayStock <= 0}
            onClick={() => {
              addToCart(product, selectedVariant, qty, false);
              navigate({ page: 'checkout' });
            }}
            className="w-full h-12 rounded-xl bg-accent text-white text-base font-semibold hover:bg-accent-dark disabled:opacity-50 transition-colors"
          >
            এখনই কিনুন (Buy Now)
          </button>

          <div className="pt-4 border-t border-slate-200">
            <h2 className="text-base font-bold text-slate-900 mb-2">পণ্যের বিবরণ</h2>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {product.description}
            </p>
          </div>
        </div>
      </div>

      {/* Real Customer Reviews */}
      <section className="mt-14 pt-10 border-t border-slate-200">
        <h2 className="text-xl font-bold text-slate-900 mb-4">
          গ্রাহক রিভিউ ({productReviews.length})
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
          <div className="lg:col-span-3 space-y-4">
            {productReviews.length === 0 ? (
              <p className="text-sm text-slate-500 bg-[#F8FAF8] border border-slate-200 rounded-2xl p-6">
                এখনো কোনো রিভিউ জমা হয়নি। এই পণ্য সম্পর্কে আপনার বাস্তব অভিজ্ঞতা প্রথম জানান।
              </p>
            ) : (
              productReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-accent">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-4 h-4 ${i < rev.rating ? 'fill-current' : 'text-slate-200'}`}
                        />
                      ))}
                    </div>
                    {(isAdmin || (user && user.uid === rev.userId)) && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteReviewDoc(rev.id);
                          await refreshCatalog();
                          showToast('রিভিউ মুছে ফেলা হয়েছে');
                        }}
                        aria-label="রিভিউ মুছুন"
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-slate-700">{rev.comment}</p>
                  <p className="text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">{rev.authorName}</span>
                    <span className="mx-1.5">·</span>
                    <span>{formatOrderDate(rev.createdAt)}</span>
                  </p>
                </article>
              ))
            )}
          </div>

          <form
            onSubmit={handleReviewSubmit}
            className="lg:col-span-2 bg-[#F8FAF8] border border-slate-200 rounded-2xl p-5 space-y-4 h-fit"
          >
            <h3 className="text-base font-bold text-slate-900">রিভিউ লিখুন</h3>
            {!user ? (
              <div className="space-y-3">
                <p className="text-sm text-slate-600">
                  আসল গ্রাহক রিভিউ নিশ্চিত করতে অনুগ্রহ করে আগে Google দিয়ে সাইন ইন করুন।
                </p>
                <button
                  type="button"
                  onClick={() => void signInGoogle()}
                  className="h-10 px-5 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark"
                >
                  Sign In with Google
                </button>
              </div>
            ) : !user.emailVerified ? (
              <div className="space-y-3">
                <p className="text-sm text-slate-600">
                  রিভিউ জমা দিতে আপনার ইমেইল ({user.email}) ভেরিফাই করুন। ইনবক্সে লিংক ক্লিক করার পর পেজটি রিলোড করুন।
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await sendEmailVerification(user);
                      showToast('ভেরিফিকেশন লিংক ইমেইলে পাঠানো হয়েছে!');
                    } catch {
                      showToast('ইমেইল পাঠাতে সমস্যা হয়েছে, একটু পর চেষ্টা করুন।');
                    }
                  }}
                  className="h-10 px-4 rounded-xl bg-brand text-white text-xs sm:text-sm font-semibold hover:bg-brand-dark"
                >
                  ভেরিফিকেশন ইমেইল আবার পাঠান
                </button>
              </div>
            ) : (
              <>
                <div>
                  <span className="text-xs font-semibold text-slate-600 block mb-1.5">
                    রেটিং দিন
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((starVal) => (
                      <button
                        key={starVal}
                        type="button"
                        onClick={() => setRating(starVal)}
                        className="p-1 text-accent"
                        aria-label={`${starVal} স্টার`}
                      >
                        <Star
                          className={`w-6 h-6 ${starVal <= rating ? 'fill-current' : 'text-slate-300'}`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="review-comment" className="text-xs font-semibold text-slate-600 block mb-1.5">
                    আপনার মতামত
                  </label>
                  <textarea
                    id="review-comment"
                    rows={3}
                    maxLength={600}
                    required
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="পণ্যটি কেমন লেগেছে লিখুন..."
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm focus:outline-none focus:border-brand"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="w-full h-11 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark disabled:opacity-50"
                >
                  {submittingReview ? 'জমা হচ্ছে...' : 'রিভিউ জমা দিন'}
                </button>
              </>
            )}
          </form>
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-14 pt-10 border-t border-slate-200">
          <h2 className="text-xl font-bold text-slate-900 mb-5">সম্পর্কিত পণ্য</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
