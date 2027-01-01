import { useEffect, useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';

interface MenuImageProps {
  src?: string;
  alt: string;
  categoryLabel?: string;
  className?: string;
}

export function MenuImage({ src, alt, categoryLabel, className = '' }: MenuImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F2F4F7] via-[#ECEFF3] to-[#E4E7EC] text-[#6B7280] select-none px-3 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <UtensilsCrossed className="w-6 h-6 text-[#9CA3AF] mb-1.5" strokeWidth={1.6} />
        <span className="text-[11px] font-medium text-[#4B5563] leading-tight line-clamp-1">
          {categoryLabel || 'Menu'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-[#F2F4F7] ${className}`}
      loading="lazy"
    />
  );
}
