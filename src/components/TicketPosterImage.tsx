'use client';

/* eslint-disable @next/next/no-img-element */

import type { SyntheticEvent } from 'react';

type TicketPosterImageProps = {
  src: string;
  alt: string;
  className?: string;
  fallbackSrc?: string;
};

const DEFAULT_FALLBACK_SRC = '/poster_1_1766653241303_originpost.webp';

export default function TicketPosterImage({
  src,
  alt,
  className = '',
  fallbackSrc = DEFAULT_FALLBACK_SRC,
}: TicketPosterImageProps) {
  const handleImageError = (event: SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget;
    if (image.dataset.fallbackApplied === '1') {
      return;
    }

    image.dataset.fallbackApplied = '1';
    image.src = fallbackSrc;
  };

  return (
    <img
      src={src || fallbackSrc}
      alt={alt}
      className={className}
      onError={handleImageError}
    />
  );
}
