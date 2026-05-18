'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Review } from '@/types';
import { useAuth } from '@/contexts/AuthContext';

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

const getReviewTargetHref = (review: ReviewWithMeta) =>
  `/movies/${review.movieId}#review-${encodeURIComponent(review.id)}`;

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

export default function MyReviewsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [reviews, setReviews] = useState<ReviewWithMeta[]>([]);
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (!user) {
      router.push('/login?redirect=/my-reviews');
      return;
    }

    const fetchData = async () => {
      setLoading(true);
      try {
        const [reviewsResponse, moviesResponse] = await Promise.all([
          fetch(`/api/reviews?userId=${user.id}&sort=latest`),
          fetch('/api/movies'),
        ]);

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
      } catch (error) {
        console.error('获取我的评论失败:', error);
        setReviews([]);
      } finally {
        setLoading(false);
      }
    };

    void fetchData();
  }, [authLoading, router, user]);

  const movieTitleMap = useMemo(() => {
    return movies.reduce((acc, movie) => {
      acc[movie.id] = movie.title;
      return acc;
    }, {} as Record<string, string>);
  }, [movies]);

  if (authLoading || loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="bg-white rounded-lg shadow-lg p-6">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-900">我的评论</h1>
          <Link
            href="/"
            className="text-sm px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-100"
          >
            返回首页
          </Link>
        </div>

        {reviews.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            你还没有发表过评论，去电影详情页写一条吧
          </div>
        ) : (
          <div className="space-y-4">
            {reviews.map((review) => (
              <div key={review.id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={getReviewTargetHref(review)}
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
                  <Link
                    href={getReviewTargetHref(review)}
                    className="text-xs px-2 py-0.5 rounded border border-[#392f59]/30 text-[#392f59] hover:bg-[#392f59]/5"
                  >
                    定位到评论
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
