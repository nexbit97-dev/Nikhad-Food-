import { useState } from 'react';
import { Leaf } from 'lucide-react';
import { safeImageUrl } from '../lib/format';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
}

export function SafeImage({ src, alt, className = '' }: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = safeImageUrl(src);

  if (!safeSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EFF6F1] to-[#E2EDE5] text-brand/70 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Leaf className="w-7 h-7 mb-1.5" strokeWidth={1.6} />
        <span className="text-xs font-medium line-clamp-2 max-w-[14ch]">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
