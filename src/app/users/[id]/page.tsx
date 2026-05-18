'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import SmartImage from '@/components/SmartImage';
import { Review } from '@/types';

type PublicUser = {
  id: string;
  username: string;
  role: 'admin' | 'customer' | 'cinema';
  avatarUrl?: string;
  createdAt: Date | string;
  updatedAt: Date | string;
};

type PublicUserPayload = {
  user: PublicUser;
  stats: {
    reviewCount: number;
    replyCount: number;
  };
};

type ReviewWithMeta = Review & {
  user?: {
    id: string;
    username: string;
    avatarUrl?: string;
  } | null;
  likedByViewer?: boolean;
};

type ReviewsPayload = {
  reviews: ReviewWithMeta[];
};

type MovieItem = {
  id: string;
  title: string;
};

type WatchMovieItem = {
  id: string;
  title: string;
  posterUrl?: string;
  genre?: string;
  releaseDate?: string;
  status?: 'now_playing' | 'coming_soon';
};

type WatchStatusItem = {
  id: string;
  status: 'want' | 'watched';
  createdAt: Date | string;
  movie: WatchMovieItem;
};

type WatchStatusPayload = {
  statuses: WatchStatusItem[];
};

const renderStars = (rating: number) => {
  const rounded = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <div className="flex items-center gap-0.5 text-sm">
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} className={star <= rounded ? 'text-yellow-400' : 'text-gray-300'}>
          ★
        </span>
      ))}
    </div>
  );
};

const roleLabelMap: Record<PublicUser['role'], string> = {
  admin: '管理员',
  customer: '普通用户',
  cinema: '影院账号',
};

function WatchMovieGrid({
  title,
  emptyText,
  movies,
}: {
  title: string;
  emptyText: string;
  movies: WatchStatusItem[];
}) {
  return (
    <div className="bg-white rounded-lg shadow-lg p-6">
      <h2 className="text-xl font-bold text-gray-900 mb-4">{title}</h2>
      {movies.length === 0 ? (
        <div className="text-gray-500 py-6 text-center">{emptyText}</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {movies.map((item) => (
            <Link
              key={item.id}
              href={`/movies/${item.movie.id}`}
              className="group border border-gray-200 rounded-lg overflow-hidden hover:shadow-md hover:border-[#392f59] transition"
            >
              <div className="aspect-[2/3] bg-gray-100">
                <SmartImage
                  src={item.movie.posterUrl || 'poster_1_1766653241303_originpost.webp'}
                  alt={item.movie.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  type="poster"
                />
              </div>
              <div className="p-3">
                <div className="font-medium text-gray-900 text-sm line-clamp-2">{item.movie.title}</div>
                <div className="text-xs text-gray-500 mt-1">{item.movie.genre || '未知类型'}</div>
                <div className="text-xs text-gray-500 mt-1">
                  {new Date(item.createdAt).toLocaleDateString('zh-CN')} 标记
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function UserPublicProfilePage() {
  const params = useParams<{ id: string | string[] }>();
  const userId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [profile, setProfile] = useState<PublicUser | null>(null);
  const [stats, setStats] = useState<{ reviewCount: number; replyCount: number }>({
    reviewCount: 0,
    replyCount: 0,
  });
  const [reviews, setReviews] = useState<ReviewWithMeta[]>([]);
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [watchStatuses, setWatchStatuses] = useState<WatchStatusItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      if (!userId) {
        setProfile(null);
        setStats({ reviewCount: 0, replyCount: 0 });
        setReviews([]);
        setMovies([]);
        setWatchStatuses([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const [profileResponse, reviewsResponse, moviesResponse, watchStatusResponse] = await Promise.all([
          fetch(`/api/public/users/${userId}`),
          fetch(`/api/reviews?userId=${userId}&sort=latest`),
          fetch('/api/movies'),
          fetch(`/api/movie-watch-status?userId=${userId}`),
        ]);

        if (profileResponse.ok) {
          const profilePayload = (await profileResponse.json()) as PublicUserPayload;
          setProfile(profilePayload.user || null);
          setStats({
            reviewCount: profilePayload.stats?.reviewCount || 0,
            replyCount: profilePayload.stats?.replyCount || 0,
          });
        } else {
          setProfile(null);
          setStats({ reviewCount: 0, replyCount: 0 });
        }

        if (reviewsResponse.ok) {
          const reviewsPayload = (await reviewsResponse.json()) as ReviewsPayload;
          setReviews(Array.isArray(reviewsPayload.reviews) ? reviewsPayload.reviews : []);
        } else {
          setReviews([]);
        }

        if (moviesResponse.ok) {
          const moviePayload = (await moviesResponse.json()) as MovieItem[];
          setMovies(Array.isArray(moviePayload) ? moviePayload : []);
        } else {
          setMovies([]);
        }

        if (watchStatusResponse.ok) {
          const watchPayload = (await watchStatusResponse.json()) as WatchStatusPayload;
          const statusList = Array.isArray(watchPayload.statuses) ? watchPayload.statuses : [];
          statusList.sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          setWatchStatuses(statusList);
        } else {
          setWatchStatuses([]);
        }
      } catch (error) {
        console.error('获取用户主页失败:', error);
        setProfile(null);
        setStats({ reviewCount: 0, replyCount: 0 });
        setReviews([]);
        setMovies([]);
        setWatchStatuses([]);
      } finally {
        setLoading(false);
      }
    };

    void fetchData();
  }, [userId]);

  const movieTitleMap = useMemo(() => {
    return movies.reduce(
      (acc, movie) => {
        acc[movie.id] = movie.title;
        return acc;
      },
      {} as Record<string, string>
    );
  }, [movies]);

  const wantedMovies = useMemo(
    () => watchStatuses.filter((item) => item.status === 'want'),
    [watchStatuses]
  );
  const watchedMovies = useMemo(
    () => watchStatuses.filter((item) => item.status === 'watched'),
    [watchStatuses]
  );

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">用户不存在</h1>
          <Link href="/movies" className="text-red-600 hover:text-red-500">
            返回电影列表
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-white rounded-lg shadow-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="w-24 h-24 rounded-full overflow-hidden bg-gray-200 flex-shrink-0">
            <SmartImage
              src={profile.avatarUrl || 'origin.jpg'}
              alt={profile.username}
              className="w-full h-full object-cover"
              type="actor"
            />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-gray-900">{profile.username}</h1>
            <div className="text-sm text-gray-600">
              账号类型：{roleLabelMap[profile.role] || profile.role}
            </div>
            <div className="text-sm text-gray-600">
              注册时间：{new Date(profile.createdAt).toLocaleDateString('zh-CN')}
            </div>
            <div className="text-sm text-gray-600">
              已发布评论 {stats.reviewCount} 条，回复 {stats.replyCount} 条
            </div>
            <div className="text-sm text-gray-600">
              想看 {wantedMovies.length} 部，看过 {watchedMovies.length} 部
            </div>
          </div>
        </div>
      </div>

      <WatchMovieGrid title="Ta 想看" emptyText="Ta 还没有标记想看的电影" movies={wantedMovies} />
      <WatchMovieGrid title="Ta 看过" emptyText="Ta 还没有标记看过的电影" movies={watchedMovies} />

      <div className="bg-white rounded-lg shadow-lg p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Ta 的评论</h2>
        {reviews.length === 0 ? (
          <div className="text-gray-500 py-8 text-center">该账号暂未发布评论</div>
        ) : (
          <div className="space-y-4">
            {reviews.map((review) => (
              <div key={review.id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/movies/${review.movieId}`}
                      className="font-semibold text-[#392f59] hover:underline"
                    >
                      {movieTitleMap[review.movieId] || `电影 #${review.movieId}`}
                    </Link>
                    <div className="text-xs text-gray-500 mt-1">
                      {new Date(review.createdAt).toLocaleString('zh-CN')}
                    </div>
                  </div>

                  {typeof review.rating === 'number' ? (
                    <div className="flex items-center gap-2">
                      {renderStars(review.rating)}
                      <span className="text-xs text-gray-500">{review.rating.toFixed(1)}</span>
                    </div>
                  ) : (
                    <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-500">
                      未评分
                    </span>
                  )}
                </div>

                <div className="mt-3 text-gray-800 whitespace-pre-wrap break-words">
                  {review.content}
                </div>

                <div className="mt-3 flex items-center gap-2">
                  {review.isSpoiler && (
                    <span className="text-xs px-2 py-0.5 rounded bg-orange-100 text-orange-700">
                      剧透
                    </span>
                  )}
                  <span className="text-xs text-gray-500">👍 {review.likes}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
