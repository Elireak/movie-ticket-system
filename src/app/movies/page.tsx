'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Noto_Sans_SC, Noto_Serif_SC } from 'next/font/google';
import { Movie } from '@/types';
import SmartImage from '@/components/SmartImage';
import { formatBoxOffice } from '@/lib/boxOffice';

const notoSans = Noto_Sans_SC({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
});

const notoSerif = Noto_Serif_SC({
  subsets: ['latin'],
  weight: ['500', '700'],
});

type SortBy = 'webRating' | 'userRating' | 'boxOffice' | null;
type SortOrder = 'asc' | 'desc';
type MovieWithSplitRatings = Movie & {
  webRating?: number;
  userRating?: number | null;
  userRatingCount?: number;
};

const getWebRating = (movie: MovieWithSplitRatings): number => {
  const value = typeof movie.webRating === 'number' ? movie.webRating : movie.rating;
  return Number.isFinite(value) ? value : 0;
};

const formatWebRating = (movie: MovieWithSplitRatings): string => {
  const rating = getWebRating(movie);
  return rating > 0 ? rating.toFixed(1) : '暂无';
};

const getUserRating = (movie: MovieWithSplitRatings): number | null => {
  const value = movie.userRating;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return value;
};

const sortModeText = (sortBy: SortBy, sortOrder: SortOrder): string => {
  if (!sortBy) {
    return '默认排序';
  }
  const label = sortBy === 'webRating' ? '评分' : sortBy === 'userRating' ? '用户评分' : '票房';
  return `${label}${sortOrder === 'desc' ? '降序' : '升序'}`;
};

function MoviesPageContent() {
  const searchParams = useSearchParams();
  const [movies, setMovies] = useState<MovieWithSplitRatings[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'now_playing' | 'coming_soon'>('now_playing');
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortBy>(null);
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const rawSort = searchParams.get('sort');
    const urlSort: SortBy =
      rawSort === 'rating'
        ? 'webRating'
        : rawSort === 'webRating' || rawSort === 'userRating' || rawSort === 'boxOffice'
        ? rawSort
        : null;
    const urlOrder = searchParams.get('order') as SortOrder | null;

    if (urlSort) {
      setSortBy(urlSort);
      setSortOrder(urlOrder === 'asc' ? 'asc' : 'desc');
    }

    const fetchMovies = async () => {
      try {
        const response = await fetch('/api/movies');
        if (!response.ok) {
          throw new Error(`请求失败：${response.status}`);
        }

        const data = await response.json();
        setMovies(Array.isArray(data) ? data : []);
        setError(null);
      } catch (fetchError) {
        console.error('获取电影列表失败:', fetchError);
        setError(fetchError instanceof Error ? fetchError.message : '未知错误');
        setMovies([]);
      } finally {
        setLoading(false);
      }
    };

    void fetchMovies();
  }, [searchParams]);

  const availableGenres = useMemo(() => {
    const genreSet = new Set<string>();
    movies.forEach((movie) => {
      (movie.genre || '').split('/').forEach((genre) => {
        const value = genre.trim();
        if (value) {
          genreSet.add(value);
        }
      });
    });
    return Array.from(genreSet);
  }, [movies]);

  const movieCounts = useMemo(() => {
    const nowPlaying = movies.filter((movie) => movie.status === 'now_playing').length;
    const comingSoon = movies.filter((movie) => movie.status === 'coming_soon').length;
    return { nowPlaying, comingSoon };
  }, [movies]);

  const filteredMovies = useMemo(() => {
    let result = movies.filter((movie) => movie.status === activeTab);

    if (searchTerm.trim()) {
      const keyword = searchTerm.toLowerCase().trim();
      result = result.filter((movie) => movie.title.toLowerCase().includes(keyword));
    }

    if (selectedGenres.length > 0) {
      result = result.filter((movie) => {
        const movieGenres = (movie.genre || '').split('/').map((genre) => genre.trim());
        return selectedGenres.every((genre) => movieGenres.includes(genre));
      });
    }

    if (sortBy) {
      let sortable = result;
      if (sortBy === 'boxOffice') {
        sortable = result.filter(
          (movie) => movie.status === 'now_playing' && Number(movie.boxOffice || 0) > 0
        );
      }

      result = [...sortable].sort((a, b) => {
        if (sortBy === 'userRating') {
          const aValue = getUserRating(a);
          const bValue = getUserRating(b);

          if (aValue === null && bValue === null) {
            return getWebRating(b) - getWebRating(a);
          }
          if (aValue === null) {
            return 1;
          }
          if (bValue === null) {
            return -1;
          }

          if (aValue !== bValue) {
            return sortOrder === 'asc' ? aValue - bValue : bValue - aValue;
          }

          return (b.userRatingCount || 0) - (a.userRatingCount || 0);
        }

        const aValue = sortBy === 'webRating' ? getWebRating(a) : Number(a.boxOffice || 0);
        const bValue = sortBy === 'webRating' ? getWebRating(b) : Number(b.boxOffice || 0);
        return sortOrder === 'asc' ? aValue - bValue : bValue - aValue;
      });
    }

    return result;
  }, [activeTab, movies, searchTerm, selectedGenres, sortBy, sortOrder]);

  if (loading) {
    return (
      <div
        className={`${notoSans.className} flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[linear-gradient(130deg,var(--scene-bg-a),var(--scene-bg-b))]`}
      >
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={`${notoSans.className} flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[linear-gradient(130deg,var(--scene-bg-a),var(--scene-bg-b))] px-4`}
      >
        <div className="w-full max-w-lg rounded-3xl border border-white/70 bg-white/90 p-8 text-center shadow-[0_24px_70px_-35px_rgba(15,23,42,0.6)] backdrop-blur">
          <h1 className={`${notoSerif.className} text-2xl text-[var(--scene-ink)]`}>加载失败</h1>
          <p className="mt-3 text-sm text-[var(--scene-muted)]">{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 px-6 py-2 text-sm font-semibold text-white shadow-[0_14px_28px_-18px_rgba(234,88,12,0.85)] transition hover:from-orange-600 hover:to-amber-600"
          >
            重试
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${notoSans.className} relative isolate min-h-[calc(100vh-4rem)] overflow-hidden bg-[linear-gradient(130deg,var(--scene-bg-a),var(--scene-bg-b))]`}
    >
      <div className="pointer-events-none absolute -left-20 top-16 h-72 w-72 rounded-full bg-orange-300/20 blur-3xl animate-drift-slower" />
      <div className="pointer-events-none absolute right-4 top-10 h-80 w-80 rounded-full bg-cyan-300/18 blur-3xl animate-drift-slow" />
      <div className="pointer-events-none absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-amber-200/24 blur-3xl animate-drift-slower" />

      <div className="relative mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 lg:px-8">
        <section className="animate-rise-in overflow-hidden rounded-[30px] border border-white/70 bg-white/85 p-6 shadow-[0_30px_90px_-45px_rgba(15,23,42,0.45)] backdrop-blur-xl sm:p-8">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_10%,rgba(251,146,60,0.15),transparent_45%)]" />
          <div className="relative">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--scene-muted)]">
                  MOVIE DISCOVERY
                </p>
                <h1 className={`${notoSerif.className} mt-2 text-4xl text-[var(--scene-ink)]`}>全部电影</h1>
                <p className="mt-2 text-sm text-[var(--scene-muted)]">
                  按类型、排序和关键字快速定位你想看的影片。
                </p>
              </div>
              <input
                type="text"
                placeholder="搜索电影名称"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="h-11 w-full rounded-full border border-slate-200 bg-white px-4 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-orange-400 focus:outline-none focus:ring-4 focus:ring-orange-100 md:w-80"
              />
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  activeTab === 'now_playing'
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-[0_12px_24px_-16px_rgba(234,88,12,0.9)]'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
                onClick={() => setActiveTab('now_playing')}
              >
                正在热映 ({movieCounts.nowPlaying})
              </button>
              <button
                type="button"
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  activeTab === 'coming_soon'
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-[0_12px_24px_-16px_rgba(234,88,12,0.9)]'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
                onClick={() => setActiveTab('coming_soon')}
              >
                即将上映 ({movieCounts.comingSoon})
              </button>
            </div>
          </div>
        </section>

        <section className="mt-6 animate-rise-in-delay rounded-2xl border border-white/70 bg-white/85 p-5 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex-1">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">类型筛选</h3>
                <div className="flex items-center gap-3 text-sm">
                  <button
                    type="button"
                    onClick={() => setSelectedGenres([...availableGenres])}
                    className="text-orange-700 transition hover:text-orange-800"
                  >
                    全选
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedGenres([])}
                    className="text-orange-700 transition hover:text-orange-800"
                  >
                    清空
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {availableGenres.map((genre) => {
                  const isSelected = selectedGenres.includes(genre);
                  return (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => {
                        setSelectedGenres((prev) =>
                          prev.includes(genre)
                            ? prev.filter((item) => item !== genre)
                            : [...prev, genre]
                        );
                      }}
                      className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                        isSelected
                          ? 'bg-orange-100 text-orange-700 ring-1 ring-orange-300'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {genre}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="w-full lg:w-96">
              <h3 className="mb-3 text-base font-semibold text-slate-900">排序</h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSortBy('webRating');
                    setSortOrder('desc');
                  }}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                    sortBy === 'webRating' && sortOrder === 'desc'
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  评分降序
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSortBy('webRating');
                    setSortOrder('asc');
                  }}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                    sortBy === 'webRating' && sortOrder === 'asc'
                      ? 'bg-slate-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  评分升序
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSortBy('userRating');
                    setSortOrder('desc');
                  }}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                    sortBy === 'userRating' && sortOrder === 'desc'
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  用户评分降序
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSortBy('userRating');
                    setSortOrder('asc');
                  }}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                    sortBy === 'userRating' && sortOrder === 'asc'
                      ? 'bg-teal-500 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  用户评分升序
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeTab === 'coming_soon') {
                      setActiveTab('now_playing');
                    }
                    setSortBy('boxOffice');
                    setSortOrder('desc');
                  }}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                    sortBy === 'boxOffice' && sortOrder === 'desc'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  票房降序
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeTab === 'coming_soon') {
                      setActiveTab('now_playing');
                    }
                    setSortBy('boxOffice');
                    setSortOrder('asc');
                  }}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                    sortBy === 'boxOffice' && sortOrder === 'asc'
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  票房升序
                </button>
                {sortBy && (
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy(null);
                      setSortOrder('desc');
                    }}
                    className="rounded-full bg-rose-100 px-3 py-1.5 text-sm font-medium text-rose-700 transition hover:bg-rose-200"
                  >
                    清除排序
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        <div className="mt-5 text-sm text-slate-600">
          当前：{activeTab === 'now_playing' ? '正在热映' : '即将上映'}
          {selectedGenres.length > 0 ? ` · ${selectedGenres.join('、')}` : ''}
          {' · '}
          {sortModeText(sortBy, sortOrder)}
          {' · 共 '}
          <span className="font-semibold text-orange-700">{filteredMovies.length}</span>
          {' 部'}
        </div>

        {filteredMovies.length > 0 ? (
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {filteredMovies.map((movie, index) => (
              <Link key={movie.id} href={`/movies/${movie.id}`} className="group relative">
                {sortBy && (
                  <div
                    className={`absolute -left-2 -top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white shadow-lg ${
                      index === 0
                        ? 'bg-amber-500'
                        : index === 1
                        ? 'bg-slate-400'
                        : index === 2
                        ? 'bg-orange-500'
                        : 'bg-slate-600'
                    }`}
                  >
                    {index + 1}
                  </div>
                )}

                <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_18px_50px_-35px_rgba(15,23,42,0.55)] transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_22px_60px_-30px_rgba(15,23,42,0.6)]">
                  <div className="relative aspect-[2/3] bg-slate-100">
                    <SmartImage
                      src={movie.posterUrl}
                      alt={movie.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      type="poster"
                    />
                    {movie.status === 'coming_soon' && (
                      <div className="absolute left-2 top-2 rounded-full bg-sky-100 px-2 py-1 text-[11px] font-semibold text-sky-700">
                        即将上映
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <h3 className="mb-1 truncate text-sm font-semibold text-slate-900">{movie.title}</h3>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center text-sm">
                        <span className="text-amber-500">★</span>
                        <span className="ml-1 font-semibold text-slate-900">{formatWebRating(movie)}</span>
                      </div>
                      {sortBy === 'boxOffice' && (
                        <div className="text-xs text-slate-600">
                          {formatBoxOffice(movie.boxOffice, { zeroText: '暂无' })}
                        </div>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          movie.status === 'now_playing'
                            ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {movie.status === 'now_playing' ? '购票' : '想看'}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      用户评分：
                      {typeof movie.userRating === 'number'
                        ? `${movie.userRating.toFixed(1)}（${movie.userRatingCount || 0}人）`
                        : '暂无'}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white/85 py-12 text-center shadow-[0_18px_50px_-35px_rgba(15,23,42,0.45)]">
            <div className="text-lg text-slate-500">暂无符合条件的电影</div>
            <p className="mt-2 text-sm text-slate-500">
              {selectedGenres.length > 0
                ? '请尝试调整筛选条件'
                : activeTab === 'now_playing'
                ? '当前没有正在热映的电影'
                : '当前没有即将上映的电影'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MoviesPage() {
  return (
    <Suspense
      fallback={
        <div
          className={`${notoSans.className} flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[linear-gradient(130deg,var(--scene-bg-a),var(--scene-bg-b))]`}
        >
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />
        </div>
      }
    >
      <MoviesPageContent />
    </Suspense>
  );
}
