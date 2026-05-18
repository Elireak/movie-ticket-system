'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Movie } from '@/types';
import { ImageUploadUtils } from '@/lib/uploadUtils';
import { formatBoxOffice } from '@/lib/boxOffice';

type RankedMovie = Movie & {
  boxOffice: number;
  webRating?: number;
  userRating?: number | null;
  userRatingCount?: number;
};

const getWebRating = (movie: RankedMovie): number => {
  const value = typeof movie.webRating === 'number' ? movie.webRating : movie.rating;
  return Number.isFinite(value) ? value : 0;
};

const formatWebRating = (movie: RankedMovie): string => {
  const rating = getWebRating(movie);
  return rating > 0 ? rating.toFixed(1) : '暂无';
};

const getUserRating = (movie: RankedMovie): number | null => {
  const value = movie.userRating;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return value;
};

export function MovieRanking() {
  const [movies, setMovies] = useState<RankedMovie[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'webRating' | 'userRating' | 'boxOffice'>(
    'webRating'
  );

  useEffect(() => {
    const fetchMovies = async () => {
      try {
        const response = await fetch('/api/movies');
        if (!response.ok) {
          throw new Error(`请求失败: ${response.status}`);
        }

        const data: Movie[] = await response.json();
        const nowPlaying = data
          .filter((movie) => movie.status === 'now_playing')
          .map((movie) => ({
            ...movie,
            boxOffice: Number(movie.boxOffice ?? 0),
          }));

        setMovies(nowPlaying);
      } catch (error) {
        console.error('获取电影排行榜失败:', error);
      } finally {
        setLoading(false);
      }
    };

    void fetchMovies();
  }, []);

  const sortedByWebRating = useMemo(
    () =>
      [...movies].sort((a, b) => {
        if (getWebRating(b) !== getWebRating(a)) {
          return getWebRating(b) - getWebRating(a);
        }
        return b.boxOffice - a.boxOffice;
      }),
    [movies]
  );

  const sortedByUserRating = useMemo(
    () =>
      [...movies].sort((a, b) => {
        const aUserRating = getUserRating(a);
        const bUserRating = getUserRating(b);

        if (aUserRating === null && bUserRating === null) {
          return getWebRating(b) - getWebRating(a);
        }
        if (aUserRating === null) {
          return 1;
        }
        if (bUserRating === null) {
          return -1;
        }
        if (bUserRating !== aUserRating) {
          return bUserRating - aUserRating;
        }
        if ((b.userRatingCount || 0) !== (a.userRatingCount || 0)) {
          return (b.userRatingCount || 0) - (a.userRatingCount || 0);
        }
        return getWebRating(b) - getWebRating(a);
      }),
    [movies]
  );

  const sortedByBoxOffice = useMemo(
    () =>
      [...movies].sort((a, b) => {
        if (b.boxOffice !== a.boxOffice) {
          return b.boxOffice - a.boxOffice;
        }
        return getWebRating(b) - getWebRating(a);
      }),
    [movies]
  );

  const displayMovies =
    activeTab === 'webRating'
      ? sortedByWebRating
      : activeTab === 'userRating'
      ? sortedByUserRating
      : sortedByBoxOffice;

  if (loading) {
    return (
      <div className="overflow-hidden rounded-lg bg-white shadow-md">
        <div className="bg-gradient-to-r from-[#392f59] to-[#4a3f6b] p-4 text-white">
          <h3 className="text-xl font-bold">电影排行榜</h3>
        </div>
        <div className="p-6 text-center text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg bg-white shadow-md">
      <div className="bg-gradient-to-r from-[#392f59] to-[#4a3f6b] p-4 text-white">
        <h3 className="text-xl font-bold">电影排行榜</h3>
      </div>

      <div className="grid grid-cols-3 border-b border-gray-200">
        <button
          type="button"
          className={`py-3 text-sm font-medium transition-colors ${
            activeTab === 'webRating'
              ? 'border-b-2 border-[#392f59] bg-gray-50 text-[#392f59]'
              : 'text-gray-600 hover:text-gray-900'
          }`}
          onClick={() => setActiveTab('webRating')}
        >
          评分排行
        </button>
        <button
          type="button"
          className={`py-3 text-sm font-medium transition-colors ${
            activeTab === 'userRating'
              ? 'border-b-2 border-[#392f59] bg-gray-50 text-[#392f59]'
              : 'text-gray-600 hover:text-gray-900'
          }`}
          onClick={() => setActiveTab('userRating')}
        >
          用户评分
        </button>
        <button
          type="button"
          className={`py-3 text-sm font-medium transition-colors ${
            activeTab === 'boxOffice'
              ? 'border-b-2 border-[#392f59] bg-gray-50 text-[#392f59]'
              : 'text-gray-600 hover:text-gray-900'
          }`}
          onClick={() => setActiveTab('boxOffice')}
        >
          票房排行
        </button>
      </div>

      <div className="p-4">
        {displayMovies.length === 0 ? (
          <div className="py-8 text-center text-gray-500">暂无数据</div>
        ) : (
          <div className="space-y-3">
            {displayMovies.slice(0, 10).map((movie, index) => (
              <Link
                key={movie.id}
                href={`/movies/${movie.id}`}
                className="group flex items-center rounded-lg p-3 transition-colors hover:bg-gray-50"
              >
                <div
                  className={`mr-3 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    index < 3
                      ? index === 0
                        ? 'bg-yellow-400 text-white'
                        : index === 1
                        ? 'bg-gray-400 text-white'
                        : 'bg-orange-400 text-white'
                      : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  {index + 1}
                </div>

                <div className="mr-3 h-16 w-12 flex-shrink-0 overflow-hidden rounded bg-gray-200">
                  <img
                    src={ImageUploadUtils.getImageUrlWithTimestamp(movie.posterUrl)}
                    alt={movie.title}
                    className="h-full w-full object-cover"
                    onError={(event) => {
                      event.currentTarget.src = '/poster_1_1766653241303_originpost.webp';
                    }}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <h4 className="truncate font-medium text-gray-900 transition-colors group-hover:text-[#392f59]">
                    {movie.title}
                  </h4>
                  <div className="mt-1 flex items-center">
                    <span className="text-sm text-yellow-400">★</span>
                    <span className="ml-1 text-sm font-medium text-black">
                      {formatWebRating(movie)}
                    </span>
                    <span className="ml-2 truncate text-xs text-gray-500">{movie.genre || '暂无类型'}</span>
                  </div>
                </div>

                <div className="flex-shrink-0 text-right">
                  {activeTab === 'boxOffice' ? (
                    <div className="text-sm font-bold text-red-600">
                      {formatBoxOffice(movie.boxOffice, { zeroText: '暂无' })}
                    </div>
                  ) : activeTab === 'userRating' ? (
                    <div className="text-sm font-bold text-[#392f59]">
                      {typeof movie.userRating === 'number' ? movie.userRating.toFixed(1) : '--'}
                    </div>
                  ) : (
                    <div className="text-sm font-medium text-black">
                      {formatBoxOffice(movie.boxOffice, { zeroText: '暂无' })}
                    </div>
                  )}

                  {activeTab === 'boxOffice' && (
                    <div className="mt-1 text-xs text-gray-500">评分 {formatWebRating(movie)}</div>
                  )}
                  {activeTab === 'userRating' && (
                    <div className="mt-1 text-xs text-gray-500">{movie.userRatingCount || 0} 人评分</div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}

        <div className="mt-4 border-t border-gray-200 pt-4">
          <Link
            href="/movies"
            className="block w-full text-center text-sm font-medium text-[#392f59] transition-colors hover:text-[#4a3f6b]"
          >
            查看完整榜单 →
          </Link>
        </div>
      </div>
    </div>
  );
}
