'use client';

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Cinema, Movie, Screening } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { ImageUploadUtils } from '@/lib/uploadUtils';

type ScreeningWithMovie = Screening & { movie?: Movie | null };

const formatScreeningTime = (startTime: Date | string): string => {
  const date = new Date(startTime);
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function CinemaDetailPage() {
  const [cinema, setCinema] = useState<Cinema | null>(null);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [screenings, setScreenings] = useState<ScreeningWithMovie[]>([]);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [loading, setLoading] = useState(true);

  const { user } = useAuth();
  const router = useRouter();
  const params = useParams<{ id: string | string[] }>();

  const cinemaId = useMemo(() => {
    const rawId = params?.id;
    return Array.isArray(rawId) ? rawId[0] : rawId;
  }, [params]);

  const fetchCinemaDetail = useCallback(async () => {
    if (!cinemaId) {
      return;
    }

    const response = await fetch(`/api/cinemas/${cinemaId}`);
    if (!response.ok) {
      throw new Error(`获取影院失败: ${response.status}`);
    }

    const data: Cinema = await response.json();
    setCinema(data);
  }, [cinemaId]);

  const fetchMoviesAndScreenings = useCallback(async () => {
    if (!cinemaId) {
      return;
    }

    const screeningsResponse = await fetch(`/api/screenings?cinemaId=${cinemaId}`);
    if (!screeningsResponse.ok) {
      throw new Error(`获取场次失败: ${screeningsResponse.status}`);
    }

    const screeningsData: ScreeningWithMovie[] = await screeningsResponse.json();
    const activeScreenings = screeningsData.filter((screening) => screening.status !== 'cancelled');
    setScreenings(activeScreenings);

    const uniqueMovieIds = [...new Set(activeScreenings.map((screening) => screening.movieId))];
    const moviePromises = uniqueMovieIds.map(async (movieId) => {
      const response = await fetch(`/api/movies/${movieId}`);
      if (!response.ok) {
        return null;
      }
      return (await response.json()) as Movie;
    });

    const movieResults = await Promise.all(moviePromises);
    const validMovies = movieResults.filter((movie): movie is Movie => movie !== null);
    setMovies(validMovies);

    setSelectedMovie((prev) => {
      if (prev && validMovies.some((movie) => movie.id === prev.id)) {
        return prev;
      }
      return validMovies[0] ?? null;
    });
  }, [cinemaId]);

  useEffect(() => {
    if (!cinemaId) {
      setLoading(false);
      return;
    }

    const loadAll = async () => {
      setLoading(true);
      try {
        await Promise.all([fetchCinemaDetail(), fetchMoviesAndScreenings()]);
      } catch (error) {
        console.error('加载影院详情失败:', error);
      } finally {
        setLoading(false);
      }
    };

    void loadAll();
  }, [cinemaId, fetchCinemaDetail, fetchMoviesAndScreenings]);

  const visibleScreenings = useMemo(() => {
    if (!selectedMovie) {
      return [];
    }

    return screenings
      .filter((screening) => screening.movieId === selectedMovie.id)
      .sort(
        (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      );
  }, [screenings, selectedMovie]);

  const handleBuyTicket = (screeningId: string) => {
    if (!user) {
      router.push(`/login?redirect=/booking?screeningId=${screeningId}`);
      return;
    }
    router.push(`/booking?screeningId=${screeningId}`);
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  if (!cinema) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">影院不存在</h1>
          <Link href="/cinemas" className="text-red-600 hover:text-red-500">
            返回影院列表
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="bg-white rounded-lg shadow-lg overflow-hidden">
        <div className="md:flex">
          <div className="md:w-2/5 bg-gray-100">
            <img
              src={ImageUploadUtils.getImageUrlWithTimestamp(cinema.avatarUrl || '')}
              alt={cinema.name}
              className="w-full h-full object-cover min-h-[260px]"
              onError={(event) => {
                event.currentTarget.src = '/poster_1_1766653241303_originpost.webp';
              }}
            />
          </div>
          <div className="md:w-3/5 p-6 md:p-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-4">{cinema.name}</h1>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-gray-700">
              <div>
                <div className="text-gray-500">地址</div>
                <div className="font-medium text-gray-900">{cinema.address}</div>
              </div>
              <div>
                <div className="text-gray-500">联系电话</div>
                <div className="font-medium text-gray-900">{cinema.phone}</div>
              </div>
              <div>
                <div className="text-gray-500">影厅数量</div>
                <div className="font-medium text-gray-900">{cinema.totalScreens} 个</div>
              </div>
              <div>
                <div className="text-gray-500">营业状态</div>
                <div className="font-medium text-green-600">营业中</div>
              </div>
            </div>
            {cinema.description && (
              <div className="mt-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-2">影院简介</h2>
                <p className="text-gray-700 leading-relaxed">{cinema.description}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-lg p-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">正在热映</h2>
        {movies.length === 0 ? (
          <p className="text-gray-500">暂无排片电影</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {movies.map((movie) => (
              <button
                key={movie.id}
                type="button"
                onClick={() => setSelectedMovie(movie)}
                className={`text-left rounded-lg overflow-hidden border transition ${
                  selectedMovie?.id === movie.id
                    ? 'border-red-500 ring-2 ring-red-200'
                    : 'border-gray-200 hover:border-red-300'
                }`}
              >
                <img
                  src={ImageUploadUtils.getImageUrlWithTimestamp(
                    movie.posterUrl || 'poster_1_1766653241303_originpost.webp'
                  )}
                  alt={movie.title}
                  className="w-full h-48 object-cover"
                  onError={(event) => {
                    event.currentTarget.src = '/poster_1_1766653241303_originpost.webp';
                  }}
                />
                <div className="p-3">
                  <div className="text-sm font-semibold text-gray-900 line-clamp-2">{movie.title}</div>
                  <div className="text-xs text-gray-500 mt-1">{movie.duration} 分钟</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg shadow-lg p-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">场次信息</h2>

        {!selectedMovie ? (
          <p className="text-gray-500">请选择电影查看场次。</p>
        ) : visibleScreenings.length === 0 ? (
          <p className="text-gray-500">《{selectedMovie.title}》暂无可售场次。</p>
        ) : (
          <div className="space-y-3">
            {visibleScreenings.map((screening) => (
              <div
                key={screening.id}
                className="border border-gray-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
              >
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm text-gray-700 flex-1">
                  <div>
                    <div className="text-gray-500">时间</div>
                    <div className="font-semibold text-gray-900">
                      {formatScreeningTime(screening.startTime)}
                    </div>
                  </div>
                  <div>
                    <div className="text-gray-500">影厅</div>
                    <div className="font-semibold text-gray-900">{screening.screenNumber} 号厅</div>
                  </div>
                  <div>
                    <div className="text-gray-500">余座</div>
                    <div className="font-semibold text-gray-900">
                      {screening.availableSeats}/{screening.totalSeats}
                    </div>
                  </div>
                  <div>
                    <div className="text-gray-500">票价</div>
                    <div className="font-semibold text-red-600">¥{screening.price}</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleBuyTicket(screening.id)}
                  disabled={screening.availableSeats <= 0}
                  className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
                >
                  {screening.availableSeats <= 0 ? '已售罄' : '选座购票'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
