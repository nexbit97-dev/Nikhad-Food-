import { Heart, ShoppingCart } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { formatBdt, getDiscountPercent } from '../lib/format';
import { Product } from '../types';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { navigate, addToCart, wishlistIds, toggleWishlist } = useStore();
  const isWished = wishlistIds.includes(product.id);
  const savePercent = getDiscountPercent(product.price, product.oldPrice);
  const badgeText =
    product.badge && product.badge !== 'none'
      ? product.badge
      : savePercent > 0
      ? `Save ${savePercent}%`
      : null;

  const badgeTone =
    product.badge === 'Best Selling'
      ? 'bg-brand text-white'
      : product.badge === 'New'
      ? 'bg-[#1F6F3E] text-white'
      : product.badge === 'Pre-order'
      ? 'bg-slate-800 text-white'
      : 'bg-accent text-white';

  return (
    <article className="group bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
      <div className="relative aspect-[4/3] bg-[#F5F7F5] overflow-hidden">
        <button
          type="button"
          onClick={() => navigate({ page: 'product', id: product.id })}
          className="w-full h-full block"
          aria-label={product.nameBn}
        >
          <SafeImage
            src={product.images[0]}
            alt={product.nameBn}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        </button>

        {badgeText && (
          <span
            className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold tracking-tight ${badgeTone}`}
          >
            {badgeText}
          </span>
        )}

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={isWished ? 'উইশলিস্ট থেকে সরান' : 'উইশলিস্টে যোগ করুন'}
          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center transition-colors shadow-xs ${
            isWished
              ? 'bg-rose-500 text-white'
              : 'bg-white/90 text-slate-600 hover:text-rose-500'
          }`}
        >
          <Heart className={`w-4 h-4 ${isWished ? 'fill-current' : ''}`} />
        </button>
      </div>

      <div className="p-3.5 sm:p-4 flex-1 flex flex-col">
        <button
          type="button"
          onClick={() => navigate({ page: 'product', id: product.id })}
          className="text-left"
        >
          <h3 className="text-[14px] sm:text-[15px] font-semibold text-slate-900 line-clamp-2 leading-snug min-h-[2.6em] group-hover:text-brand transition-colors">
            {product.nameBn}
          </h3>
        </button>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-base sm:text-lg font-bold text-brand tabular-nums">
            {formatBdt(product.price)}
          </span>
          {product.oldPrice && product.oldPrice > product.price && (
            <span className="text-xs sm:text-sm text-slate-400 line-through tabular-nums">
              {formatBdt(product.oldPrice)}
            </span>
          )}
        </div>

        <div className="mt-auto pt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => addToCart(product, product.variants[0], 1, true)}
            className="h-9 sm:h-10 px-2 rounded-xl border border-brand text-brand text-xs font-semibold hover:bg-[#EFF6F1] transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">কার্টে যোগ</span>
          </button>
          <button
            type="button"
            onClick={() => {
              addToCart(product, product.variants[0], 1, false);
              navigate({ page: 'checkout' });
            }}
            className="h-9 sm:h-10 px-2 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-dark transition-colors flex items-center justify-center whitespace-nowrap"
          >
            এখনই কিনুন
          </button>
        </div>
      </div>
    </article>
  );
}
