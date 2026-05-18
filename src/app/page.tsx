'use client';

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Movie } from '@/types';
import { ImageUploadUtils } from '@/lib/uploadUtils';
import { MovieRanking } from '@/components/MovieRanking';
import { useAuth } from '@/contexts/AuthContext';

type MovieWithSplitRatings = Movie & {
  webRating?: number;
  userRating?: number | null;
  userRatingCount?: number;
};

type RecommendedMovie = MovieWithSplitRatings & {
  recommendationScore?: number;
  recommendationReasons?: string[];
};

type RecommendationsPayload = {
  recommendations: RecommendedMovie[];
  meta?: {
    personalized?: boolean;
    summary?: string;
  };
};

type RecommendationFeedbackType = 'not_interested' | 'less_like_this';

type RecommendationFeedbackActions = {
  menuOpen: boolean;
  loadingType?: RecommendationFeedbackType | null;
  onToggleMenu: () => void;
  onFeedback: (type: RecommendationFeedbackType) => void;
};

const getWebRating = (movie: MovieWithSplitRatings): number => {
  const value = typeof movie.webRating === 'number' ? movie.webRating : movie.rating;
  return Number.isFinite(value) ? value : 0;
};

const formatWebRating = (movie: MovieWithSplitRatings): string => {
  const rating = getWebRating(movie);
  return rating > 0 ? rating.toFixed(1) : '暂无';
};

function SectionHeader({
  title,
  count,
  moreHref = '/movies',
}: {
  title: string;
  count?: number;
  moreHref?: string;
}) {
  return (
    <div className="mb-6 flex items-end justify-between">
      <div className="flex items-baseline">
        <h2 className="text-2xl font-bold text-gray-900">{title}</h2>
        {typeof count === 'number' && (
          <span className="ml-2 text-sm text-gray-500">({count}部)</span>
        )}
      </div>
      <Link href={moreHref} className="text-sm text-[#392f59] transition-colors hover:text-[#4a3f6b]">
        更多 →
      </Link>
    </div>
  );
}

function MovieCard({
  movie,
  actionText,
  feedbackActions,
}: {
  movie: MovieWithSplitRatings;
  actionText: string;
  feedbackActions?: RecommendationFeedbackActions;
}) {
  const hasUserRating = typeof movie.userRating === 'number';

  return (
    <Link href={`/movies/${movie.id}`} className="group block">
      <div className="overflow-hidden rounded-lg bg-white shadow-md transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
        <div className="relative">
          <div className="aspect-[2/3] bg-gray-200">
            <img
              src={ImageUploadUtils.getImageUrlWithTimestamp(movie.posterUrl)}
              alt={movie.title}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              onError={(event) => {
                event.currentTarget.src = '/poster_1_1766653241303_originpost.webp';
              }}
            />
          </div>

          <div className="absolute left-2 top-2 flex items-center rounded bg-black/70 px-2 py-1 text-sm font-bold text-yellow-400">
            <span>★</span>
            <span className="ml-1">{formatWebRating(movie)}</span>
          </div>

          {feedbackActions && (
            <div className="absolute right-2 top-2 z-20">
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  feedbackActions.onToggleMenu();
                }}
                disabled={!!feedbackActions.loadingType}
                className="relative z-30 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-gray-700 shadow-sm hover:bg-white disabled:opacity-50"
                aria-label="推荐操作"
              >
                ⋯
              </button>

              {feedbackActions.menuOpen && (
                <div className="absolute right-0 top-8 w-28 overflow-hidden rounded-md border border-gray-200 bg-white shadow-lg">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      feedbackActions.onFeedback('not_interested');
                    }}
                    disabled={!!feedbackActions.loadingType}
                    className="w-full px-3 py-2 text-left text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    {feedbackActions.loadingType === 'not_interested' ? '处理中...' : '不感兴趣'}
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      feedbackActions.onFeedback('less_like_this');
                    }}
                    disabled={!!feedbackActions.loadingType}
                    className="w-full px-3 py-2 text-left text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    {feedbackActions.loadingType === 'less_like_this' ? '处理中...' : '减少同类'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4">
          <h3 className="line-clamp-1 mb-2 text-base font-semibold text-gray-900 transition-colors group-hover:text-[#392f59]">
            {movie.title}
          </h3>
          <p className="line-clamp-1 text-sm text-gray-600">{movie.genre || '暂无类型'}</p>
          <p className="mt-2 text-xs text-gray-500">
            用户评分：{hasUserRating ? `${movie.userRating?.toFixed(1)}（${movie.userRatingCount || 0}人）` : '暂无'}
          </p>
          <button
            type="button"
            className="mt-3 w-full rounded-md bg-[#392f59] py-2 text-sm font-medium text-white transition-colors hover:bg-[#4a3f6b]"
          >
            {actionText}
          </button>
        </div>
      </div>
    </Link>
  );
}

export default function HomePage() {
  const { user, loading: authLoading } = useAuth();
  const [movies, setMovies] = useState<MovieWithSplitRatings[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendedMovie[]>([]);
  const [recommendationSummary, setRecommendationSummary] = useState('');
  const [recommendationLoading, setRecommendationLoading] = useState(false);
  const [feedbackLoading, setFeedbackLoading] = useState<{
    movieId: string;
    type: RecommendationFeedbackType;
  } | null>(null);
  const [feedbackMenuMovieId, setFeedbackMenuMovieId] = useState<string | null>(null);

  useEffect(() => {
    const fetchMovies = async () => {
      try {
        const response = await fetch('/api/movies');
        if (!response.ok) {
          return;
        }
        const data = await response.json();
        setMovies(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error('获取电影列表失败:', error);
      }
    };

    void fetchMovies();
  }, []);

  const fetchRecommendations = useCallback(async () => {
    if (authLoading) {
      return;
    }

    setRecommendationLoading(true);
    try {
      const params = new URLSearchParams({ limit: '8' });
      const response = await fetch(`/api/recommendations?${params.toString()}`);
      if (!response.ok) {
        setRecommendations([]);
        setRecommendationSummary('');
        return;
      }

      const data = (await response.json()) as RecommendationsPayload;
      setRecommendations(Array.isArray(data.recommendations) ? data.recommendations : []);
      setRecommendationSummary(data.meta?.summary || '');
    } catch (error) {
      console.error('获取推荐失败:', error);
      setRecommendations([]);
      setRecommendationSummary('');
    } finally {
      setRecommendationLoading(false);
    }
  }, [authLoading]);

  useEffect(() => {
    if (authLoading) {
      return;
    }
    void fetchRecommendations();
  }, [authLoading, fetchRecommendations, user?.id]);

  useEffect(() => {
    setFeedbackMenuMovieId(null);
  }, [user?.id]);

  const handleRecommendationFeedback = useCallback(
    async (movieId: string, type: RecommendationFeedbackType) => {
      if (!user?.id) {
        return;
      }

      setFeedbackLoading({ movieId, type });
      try {
        const response = await fetch('/api/recommendations/feedback', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            movieId,
            type,
          }),
        });

        if (!response.ok) {
          const payload = await response.json().catch(() => ({} as { error?: string }));
          alert(payload.error || '提交反馈失败');
          return;
        }

        setFeedbackMenuMovieId(null);
        setRecommendations((prev) => prev.filter((movie) => movie.id !== movieId));
        await fetchRecommendations();
      } catch (error) {
        console.error('提交推荐反馈失败:', error);
        alert('提交反馈失败，请稍后重试');
      } finally {
        setFeedbackLoading(null);
      }
    },
    [fetchRecommendations, user?.id]
  );

  const nowPlayingMovies = useMemo(
    () => movies.filter((movie) => movie.status === 'now_playing'),
    [movies]
  );
  const comingSoonMovies = useMemo(
    () => movies.filter((movie) => movie.status === 'coming_soon'),
    [movies]
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-7xl px-4 pb-10 pt-10 sm:px-6 lg:px-8">
        <div className="flex gap-8">
          <div className="min-w-0 flex-1">
            <section className="mb-12">
              <SectionHeader title={user ? '为你推荐' : '热门推荐'} />
              {recommendationSummary && (
                <div className="mb-4 rounded-md border border-purple-200 bg-purple-50 px-3 py-2 text-sm text-[#392f59]">
                  {recommendationSummary}
                </div>
              )}

              {recommendationLoading ? (
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-8">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div
                      key={`recommendation-skeleton-${index}`}
                      className="h-80 animate-pulse rounded-lg bg-white shadow-md"
                    />
                  ))}
                </div>
              ) : recommendations.length > 0 ? (
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-8">
                  {recommendations.map((movie) => (
                    <MovieCard
                      key={`recommend-${movie.id}`}
                      movie={movie}
                      actionText={movie.status === 'now_playing' ? '购票' : '预售'}
                      feedbackActions={
                        user
                          ? {
                              menuOpen: feedbackMenuMovieId === movie.id,
                              loadingType:
                                feedbackLoading?.movieId === movie.id
                                  ? feedbackLoading.type
                                  : null,
                              onToggleMenu: () =>
                                setFeedbackMenuMovieId((prev) =>
                                  prev === movie.id ? null : movie.id
                                ),
                              onFeedback: (type) =>
                                void handleRecommendationFeedback(movie.id, type),
                            }
                          : undefined
                      }
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-md bg-white p-4 text-sm text-gray-500 shadow-md">
                  暂无可用推荐，稍后再试
                </div>
              )}
            </section>

            <section className="mb-12">
              <SectionHeader title="正在热映" count={nowPlayingMovies.length} />
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-8">
                {nowPlayingMovies.slice(0, 8).map((movie) => (
                  <MovieCard key={movie.id} movie={movie} actionText="购票" />
                ))}
              </div>
            </section>

            {comingSoonMovies.length > 0 && (
              <section>
                <SectionHeader title="即将上映" count={comingSoonMovies.length} />
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-8">
                  {comingSoonMovies.slice(0, 8).map((movie) => (
                    <MovieCard key={movie.id} movie={movie} actionText="预售" />
                  ))}
                </div>
              </section>
            )}
          </div>

          <div className="hidden w-80 flex-shrink-0 lg:block">
            <div className="sticky top-8">
              <MovieRanking />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
