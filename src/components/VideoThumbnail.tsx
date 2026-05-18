'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from 'react';

interface VideoThumbnailProps {
  videoUrl: string;
  className?: string;
}

export default function VideoThumbnail({ videoUrl, className = '' }: VideoThumbnailProps) {
  const [thumbnailUrl, setThumbnailUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!videoUrl) {
      queueMicrotask(() => {
        setThumbnailUrl('');
        setLoading(false);
      });
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) {
      queueMicrotask(() => {
        setLoading(false);
      });
      return;
    }

    let revokedUrl = '';
    queueMicrotask(() => {
      setLoading(true);
    });

    const handleLoadedMetadata = () => {
      video.currentTime = 0;
    };

    const handleSeeked = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setLoading(false);
        return;
      }

      canvas.width = video.videoWidth || 320;
      canvas.height = video.videoHeight || 180;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      canvas.toBlob(
        (blob) => {
          if (blob) {
            revokedUrl = URL.createObjectURL(blob);
            setThumbnailUrl(revokedUrl);
          }
          setLoading(false);
        },
        'image/jpeg',
        0.85
      );
    };

    const handleError = () => {
      setThumbnailUrl('');
      setLoading(false);
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('seeked', handleSeeked);
    video.addEventListener('error', handleError);
    video.src = videoUrl;
    video.load();

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('seeked', handleSeeked);
      video.removeEventListener('error', handleError);
      if (revokedUrl) {
        URL.revokeObjectURL(revokedUrl);
      }
    };
  }, [videoUrl]);

  return (
    <>
      <video ref={videoRef} style={{ display: 'none' }} crossOrigin="anonymous" />
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {loading ? (
        <div className={`bg-gray-200 animate-pulse ${className}`} />
      ) : thumbnailUrl ? (
        <img src={thumbnailUrl} alt="视频缩略图" className={className} />
      ) : (
        <div className={`bg-gray-200 flex items-center justify-center text-gray-500 ${className}`}>
          视频
        </div>
      )}
    </>
  );
}
