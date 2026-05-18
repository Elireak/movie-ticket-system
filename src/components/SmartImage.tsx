
/* eslint-disable @next/next/no-img-element */

import { ImageUploadUtils } from '@/lib/uploadUtils';

interface SmartImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallback?: string;
  type?: 'poster' | 'actor' | 'cinema';
}

export default function SmartImage({
  src,
  alt,
  className = '',
  fallback = 'origin.jpg',
  type = 'poster',
}: SmartImageProps) {
  const actualFallback =
    type === 'poster' || type === 'cinema'
      ? 'poster_1_1766653241303_originpost.webp'
      : fallback;

  const initialSrc = ImageUploadUtils.getImageUrlWithTimestamp(src);

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const hasRetriedRootPath = img.dataset.retriedRootPath === '1';

    if (!hasRetriedRootPath && src) {
      const filename = src.split('/').pop();
      if (filename) {
        const retrySrc = ImageUploadUtils.getImageUrlWithTimestamp(`/${filename}`);
        img.dataset.retriedRootPath = '1';
        img.src = retrySrc;
        return;
      }
    }

    img.src = actualFallback;
  };

  return (
    <img
      key={`${src || 'empty'}-${actualFallback}`}
      src={initialSrc}
      alt={alt}
      className={className}
      onError={handleImageError}
    />
  );
}

