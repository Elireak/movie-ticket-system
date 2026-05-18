'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Noto_Sans_SC, Noto_Serif_SC } from 'next/font/google';
import { Movie, Screening, Review, ReviewReply } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import SmartImage from '@/components/SmartImage';
import VideoThumbnail from '@/components/VideoThumbnail';
import { formatBoxOffice } from '@/lib/boxOffice';

const notoSans = Noto_Sans_SC({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
});

const notoSerif = Noto_Serif_SC({
  subsets: ['latin'],
  weight: ['500', '700'],
});

type ScreeningWithCinema = Screening & {
  cinema?: {
    name?: string;
    address?: string;
  };
};

type ReviewWithUser = Review & {
  user?: {
    id: string;
    username: string;
    avatarUrl?: string;
  } | null;
  likedByViewer?: boolean;
};

type ReviewReplyWithUser = ReviewReply & {
  user?: {
    id: string;
    username: string;
    avatarUrl?: string;
  } | null;
  replyToUser?: {
    id: string;
    username: string;
    avatarUrl?: string;
  } | null;
};

type ReviewsPayload = {
  reviews: ReviewWithUser[];
  stats?: {
    total: number;
    ratedTotal?: number;
    averageRating: number;
    ratingDistribution?: Array<{ score: number; count: number }>;
  };
};

type RepliesPayload = {
  replies: ReviewReplyWithUser[];
};

type ReplyTarget = {
  replyToUserId?: string;
  replyToReplyId?: string;
  username?: string;
};

type MovieWatchStatusValue = 'want' | 'watched';

type MovieWatchStatusPayload = {
  stats?: {
    wantCount: number;
    watchedCount: number;
  };
  currentUserStatus?: MovieWatchStatusValue | null;
};

const defaultStats = {
  total: 0,
  ratedTotal: 0,
  averageRating: 0,
  ratingDistribution: [] as Array<{ score: number; count: number }>,
};

const getReviewIdFromHash = () => {
  if (typeof window === 'undefined') {
    return null;
  }

  const hash = window.location.hash;
  if (!hash.startsWith('#review-')) {
    return null;
  }

  const rawReviewId = hash.slice('#review-'.length);
  try {
    return decodeURIComponent(rawReviewId);
  } catch {
    return rawReviewId;
  }
};

const renderStars = (rating: number, sizeClass = 'text-base') => {
  const rounded = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <div className={`flex items-center gap-0.5 ${sizeClass}`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} className={star <= rounded ? 'text-yellow-400' : 'text-gray-300'}>
          ★
        </span>
      ))}
    </div>
  );
};

const formatWebRating = (movie: Movie): string => {
  const rating = typeof movie.webRating === 'number' ? movie.webRating : movie.rating;
  return Number.isFinite(rating) && rating > 0 ? rating.toFixed(1) : '暂无评分';
};

const formatDuration = (duration: number): string =>
  Number.isFinite(duration) && duration > 0 ? `${duration} 分钟` : '暂无时长';

export default function MovieDetailPage() {
  const [movie, setMovie] = useState<Movie | null>(null);
  const [screenings, setScreenings] = useState<ScreeningWithCinema[]>([]);
  const [reviews, setReviews] = useState<ReviewWithUser[]>([]);
  const [repliesByReview, setRepliesByReview] = useState<Record<string, ReviewReplyWithUser[]>>({});
  const [reviewStats, setReviewStats] = useState(defaultStats);
  const [expandedSpoilers, setExpandedSpoilers] = useState<Set<string>>(new Set());

  const [movieLoaded, setMovieLoaded] = useState(false);
  const [screeningsLoaded, setScreeningsLoaded] = useState(false);
  const [reviewsLoaded, setReviewsLoaded] = useState(false);
  const [repliesLoaded, setRepliesLoaded] = useState(false);
  const [watchStatusLoaded, setWatchStatusLoaded] = useState(false);

  const [reviewSort, setReviewSort] = useState<'latest' | 'hot'>('latest');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [watchActionLoading, setWatchActionLoading] = useState<MovieWatchStatusValue | null>(null);
  const [watchStatus, setWatchStatus] = useState<MovieWatchStatusValue | null>(null);
  const [watchStats, setWatchStats] = useState<{ wantCount: number; watchedCount: number }>({
    wantCount: 0,
    watchedCount: 0,
  });
  const [submittingReplyReviewId, setSubmittingReplyReviewId] = useState<string | null>(null);
  const [actingReviewId, setActingReviewId] = useState<string | null>(null);
  const [actingReplyId, setActingReplyId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyTargets, setReplyTargets] = useState<Record<string, ReplyTarget | null>>({});
  const [visibleReplyForms, setVisibleReplyForms] = useState<Record<string, boolean>>({});
  const [pendingReplyScrollReviewId, setPendingReplyScrollReviewId] = useState<string | null>(null);
  const [pendingReviewScrollId, setPendingReviewScrollId] = useState<string | null>(null);
  const [highlightedReviewId, setHighlightedReviewId] = useState<string | null>(null);

  const [reviewForm, setReviewForm] = useState<{
    rating: number | null;
    content: string;
    isSpoiler: boolean;
  }>({
    rating: null,
    content: '',
    isSpoiler: false,
  });

  const { user } = useAuth();
  const params = useParams<{ id: string | string[] }>();
  const router = useRouter();
  const movieId = Array.isArray(params.id) ? params.id[0] : params.id;

  const fetchMovieDetail = useCallback(async () => {
    if (!movieId) {
      setMovie(null);
      setMovieLoaded(true);
      return;
    }

    setMovieLoaded(false);

    try {
      const response = await fetch(`/api/movies/${movieId}`);
      if (!response.ok) {
        setMovie(null);
        return;
      }

      const data = (await response.json()) as Movie;
      setMovie(data);
    } catch (error) {
      console.error('获取电影详情失败:', error);
      setMovie(null);
    } finally {
      setMovieLoaded(true);
    }
  }, [movieId]);

  const fetchScreenings = useCallback(async () => {
    if (!movieId) {
      setScreenings([]);
      setScreeningsLoaded(true);
      return;
    }

    setScreeningsLoaded(false);

    try {
      const response = await fetch(`/api/screenings?movieId=${movieId}`);
      if (!response.ok) {
        setScreenings([]);
        return;
      }

      const data = (await response.json()) as ScreeningWithCinema[];
      setScreenings(data.filter((screening) => screening.status !== 'cancelled'));
    } catch (error) {
      console.error('获取场次信息失败:', error);
      setScreenings([]);
    } finally {
      setScreeningsLoaded(true);
    }
  }, [movieId]);

  const fetchReviews = useCallback(async () => {
    if (!movieId) {
      setReviews([]);
      setReviewStats(defaultStats);
      setReviewsLoaded(true);
      return;
    }

    try {
      const params = new URLSearchParams({
        movieId,
        sort: reviewSort,
      });

      const response = await fetch(`/api/reviews?${params.toString()}`);
      if (!response.ok) {
        setReviews([]);
        setReviewStats(defaultStats);
        return;
      }

      const data = (await response.json()) as ReviewsPayload;
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
      setReviewStats({
        total: data.stats?.total || 0,
        ratedTotal: data.stats?.ratedTotal || 0,
        averageRating: data.stats?.averageRating || 0,
        ratingDistribution: data.stats?.ratingDistribution || [],
      });
    } catch (error) {
      console.error('获取评论失败:', error);
      setReviews([]);
      setReviewStats(defaultStats);
    } finally {
      setReviewsLoaded(true);
    }
  }, [movieId, reviewSort]);

  const fetchReplies = useCallback(async () => {
    if (!movieId) {
      setRepliesByReview({});
      setRepliesLoaded(true);
      return;
    }

    try {
      const response = await fetch(`/api/replies?movieId=${movieId}`);
      if (!response.ok) {
        setRepliesByReview({});
        return;
      }

      const data = (await response.json()) as RepliesPayload;
      const rawReplies = Array.isArray(data.replies) ? data.replies : [];
      const grouped = rawReplies.reduce(
        (acc, reply) => {
          if (!acc[reply.reviewId]) {
            acc[reply.reviewId] = [];
          }
          acc[reply.reviewId].push(reply);
          return acc;
        },
        {} as Record<string, ReviewReplyWithUser[]>
      );

      Object.values(grouped).forEach((replyList) => {
        replyList.sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
      });

      setRepliesByReview(grouped);
    } catch (error) {
      console.error('获取回复失败:', error);
      setRepliesByReview({});
    } finally {
      setRepliesLoaded(true);
    }
  }, [movieId]);

  const fetchWatchStatus = useCallback(async () => {
    if (!movieId) {
      setWatchStatus(null);
      setWatchStats({ wantCount: 0, watchedCount: 0 });
      setWatchStatusLoaded(true);
      return;
    }

    setWatchStatusLoaded(false);
    try {
      const response = await fetch(`/api/movie-watch-status?movieId=${movieId}`);
      if (!response.ok) {
        setWatchStatus(null);
        setWatchStats({ wantCount: 0, watchedCount: 0 });
        return;
      }

      const payload = (await response.json()) as MovieWatchStatusPayload;
      setWatchStatus(payload.currentUserStatus || null);
      setWatchStats({
        wantCount: payload.stats?.wantCount || 0,
        watchedCount: payload.stats?.watchedCount || 0,
      });
    } catch (error) {
      console.error('获取想看/看过状态失败:', error);
      setWatchStatus(null);
      setWatchStats({ wantCount: 0, watchedCount: 0 });
    } finally {
      setWatchStatusLoaded(true);
    }
  }, [movieId]);

  useEffect(() => {
    void fetchMovieDetail();
    void fetchScreenings();
  }, [fetchMovieDetail, fetchScreenings]);

  useEffect(() => {
    void fetchReviews();
  }, [fetchReviews, user?.id]);

  useEffect(() => {
    void fetchReplies();
  }, [fetchReplies]);

  useEffect(() => {
    void fetchWatchStatus();
  }, [fetchWatchStatus, user?.id]);

  useEffect(() => {
    const syncPendingReviewScroll = () => {
      setPendingReviewScrollId(getReviewIdFromHash());
    };

    syncPendingReviewScroll();
    window.addEventListener('hashchange', syncPendingReviewScroll);

    return () => {
      window.removeEventListener('hashchange', syncPendingReviewScroll);
    };
  }, []);

  useEffect(() => {
    if (!pendingReviewScrollId || !reviewsLoaded) {
      return;
    }

    const targetReviewExists = reviews.some((review) => review.id === pendingReviewScrollId);
    if (!targetReviewExists) {
      setPendingReviewScrollId(null);
      return;
    }

    const timer = window.setTimeout(() => {
      const element = document.getElementById(`review-${pendingReviewScrollId}`);
      if (!element) {
        return;
      }

      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedReviewId(pendingReviewScrollId);
      setPendingReviewScrollId(null);
    }, 100);

    return () => {
      window.clearTimeout(timer);
    };
  }, [pendingReviewScrollId, reviews, reviewsLoaded]);

  useEffect(() => {
    if (!highlightedReviewId) {
      return;
    }

    const timer = window.setTimeout(() => {
      setHighlightedReviewId((current) => (current === highlightedReviewId ? null : current));
    }, 2800);

    return () => {
      window.clearTimeout(timer);
    };
  }, [highlightedReviewId]);

  useEffect(() => {
    if (!pendingReplyScrollReviewId) {
      return;
    }
    if (!visibleReplyForms[pendingReplyScrollReviewId]) {
      return;
    }

    const element = document.getElementById(`reply-form-${pendingReplyScrollReviewId}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const textarea = element.querySelector('textarea');
      if (textarea instanceof HTMLTextAreaElement) {
        textarea.focus();
      }
    }
    setPendingReplyScrollReviewId(null);
  }, [pendingReplyScrollReviewId, visibleReplyForms]);

  const handleBuyTicket = (screeningId: string) => {
    if (!user) {
      if (movieId) {
        router.push(`/login?redirect=/movies/${movieId}`);
      } else {
        router.push('/login');
      }
      return;
    }
    router.push(`/booking?screeningId=${screeningId}`);
  };

  const handleToggleWatchStatus = async (status: MovieWatchStatusValue) => {
    if (!movieId) {
      return;
    }
    if (!user) {
      router.push(`/login?redirect=/movies/${movieId}`);
      return;
    }

    setWatchActionLoading(status);
    try {
      const response = await fetch('/api/movie-watch-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          movieId,
          status,
        }),
      });

      const payload = (await response.json().catch(() => ({} as MovieWatchStatusPayload & { error?: string })));
      if (!response.ok) {
        alert(payload.error || '操作失败，请稍后重试');
        return;
      }

      setWatchStatus(payload.currentUserStatus || null);
      setWatchStats({
        wantCount: payload.stats?.wantCount || 0,
        watchedCount: payload.stats?.watchedCount || 0,
      });
    } catch (error) {
      console.error('更新想看/看过状态失败:', error);
      alert('操作失败，请稍后重试');
    } finally {
      setWatchActionLoading(null);
    }
  };

  const handleSubmitReview = async () => {
    if (!movieId) {
      return;
    }

    if (!user) {
      router.push(`/login?redirect=/movies/${movieId}`);
      return;
    }

    const content = reviewForm.content.trim();
    if (content.length < 5) {
      alert('评论内容至少 5 个字');
      return;
    }

    setSubmittingReview(true);
    try {
      const response = await fetch('/api/reviews', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          movieId,
          rating: reviewForm.rating,
          content,
          isSpoiler: reviewForm.isSpoiler,
        }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({} as { error?: string }));
        alert(payload.error || '发布评论失败');
        return;
      }

      setReviewForm((prev) => ({
        ...prev,
        rating: null,
        content: '',
        isSpoiler: false,
      }));
      setShowReviewForm(false);
      await fetchReviews();
    } catch (error) {
      console.error('发布评论失败:', error);
      alert('发布评论失败，请稍后重试');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleLikeReview = async (reviewId: string) => {
    if (!user) {
      if (movieId) {
        router.push(`/login?redirect=/movies/${movieId}`);
      } else {
        router.push('/login');
      }
      return;
    }

    setActingReviewId(reviewId);
    try {
      const response = await fetch(`/api/reviews/${reviewId}/like`, {
        method: 'POST',
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({} as { error?: string }));
        alert(payload.error || '操作失败');
        return;
      }

      const payload = (await response.json()) as { review?: ReviewWithUser };
      if (!payload.review) {
        return;
      }

      setReviews((prev) =>
        prev.map((item) => (item.id === reviewId ? { ...item, ...payload.review } : item))
      );
    } catch (error) {
      console.error('点赞评论失败:', error);
      alert('点赞失败，请稍后重试');
    } finally {
      setActingReviewId(null);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!user) {
      return;
    }

    if (!window.confirm('确定删除这条评论吗？')) {
      return;
    }

    setActingReviewId(reviewId);
    try {
      const response = await fetch(`/api/reviews/${reviewId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({} as { error?: string }));
        alert(payload.error || '删除失败');
        return;
      }

      setExpandedSpoilers((prev) => {
        const next = new Set(prev);
        next.delete(reviewId);
        return next;
      });

      setRepliesByReview((prev) => {
        if (!prev[reviewId]) {
          return prev;
        }

        const next = { ...prev };
        delete next[reviewId];
        return next;
      });
      setReplyDrafts((prev) => {
        if (!(reviewId in prev)) {
          return prev;
        }

        const next = { ...prev };
        delete next[reviewId];
        return next;
      });
      setReplyTargets((prev) => {
        if (!(reviewId in prev)) {
          return prev;
        }

        const next = { ...prev };
        delete next[reviewId];
        return next;
      });
      setVisibleReplyForms((prev) => {
        if (!(reviewId in prev)) {
          return prev;
        }

        const next = { ...prev };
        delete next[reviewId];
        return next;
      });

      await fetchReviews();
    } catch (error) {
      console.error('删除评论失败:', error);
      alert('删除失败，请稍后重试');
    } finally {
      setActingReviewId(null);
    }
  };

  const handleReplyToReview = (review: ReviewWithUser) => {
    setPendingReplyScrollReviewId(review.id);
    setVisibleReplyForms((prev) => ({
      ...prev,
      [review.id]: true,
    }));
    setReplyTargets((prev) => ({
      ...prev,
      [review.id]: review.userId
        ? {
            replyToUserId: review.userId,
            username: review.user?.username || '楼主',
          }
        : null,
    }));
  };

  const handleReplyToReply = (reviewId: string, reply: ReviewReplyWithUser) => {
    setPendingReplyScrollReviewId(reviewId);
    setVisibleReplyForms((prev) => ({
      ...prev,
      [reviewId]: true,
    }));
    setReplyTargets((prev) => ({
      ...prev,
      [reviewId]: {
        replyToUserId: reply.userId,
        replyToReplyId: reply.id,
        username: reply.user?.username || '该用户',
      },
    }));
  };

  const clearReplyTarget = (reviewId: string) => {
    setPendingReplyScrollReviewId((prev) => (prev === reviewId ? null : prev));
    setVisibleReplyForms((prev) => ({
      ...prev,
      [reviewId]: false,
    }));
    setReplyTargets((prev) => ({
      ...prev,
      [reviewId]: null,
    }));
    setReplyDrafts((prev) => ({
      ...prev,
      [reviewId]: '',
    }));
  };

  const handleSubmitReply = async (reviewId: string) => {
    if (!movieId) {
      return;
    }

    if (!user) {
      router.push(`/login?redirect=/movies/${movieId}`);
      return;
    }

    const content = (replyDrafts[reviewId] || '').trim();
    if (!content) {
      alert('回复内容不能为空');
      return;
    }

    const target = replyTargets[reviewId];
    setSubmittingReplyReviewId(reviewId);
    try {
      const response = await fetch('/api/replies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reviewId,
          content,
          replyToUserId: target?.replyToUserId,
          replyToReplyId: target?.replyToReplyId,
        }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({} as { error?: string }));
        alert(payload.error || '回复失败');
        return;
      }

      const payload = (await response.json()) as { reply?: ReviewReplyWithUser };
      const createdReply = payload.reply;
      if (createdReply) {
        setRepliesByReview((prev) => {
          const nextReplyList = [...(prev[reviewId] || []), createdReply];
          nextReplyList.sort(
            (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
          return {
            ...prev,
            [reviewId]: nextReplyList,
          };
        });
      } else {
        await fetchReplies();
      }

      setReplyDrafts((prev) => ({
        ...prev,
        [reviewId]: '',
      }));
      setReplyTargets((prev) => ({
        ...prev,
        [reviewId]: null,
      }));
      setVisibleReplyForms((prev) => ({
        ...prev,
        [reviewId]: false,
      }));
    } catch (error) {
      console.error('发布回复失败:', error);
      alert('回复失败，请稍后重试');
    } finally {
      setSubmittingReplyReviewId(null);
    }
  };

  const handleDeleteReply = async (reviewId: string, replyId: string) => {
    if (!user) {
      return;
    }

    if (!window.confirm('确定删除这条回复吗？')) {
      return;
    }

    setActingReplyId(replyId);
    try {
      const response = await fetch(`/api/replies/${replyId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({} as { error?: string }));
        alert(payload.error || '删除回复失败');
        return;
      }

      setRepliesByReview((prev) => ({
        ...prev,
        [reviewId]: (prev[reviewId] || []).filter((reply) => reply.id !== replyId),
      }));

      setReplyTargets((prev) => {
        const current = prev[reviewId];
        if (!current || current.replyToReplyId !== replyId) {
          return prev;
        }

        return {
          ...prev,
          [reviewId]: null,
        };
      });
    } catch (error) {
      console.error('删除回复失败:', error);
      alert('删除回复失败，请稍后重试');
    } finally {
      setActingReplyId(null);
    }
  };

  const loading =
    !movieLoaded || !screeningsLoaded || !reviewsLoaded || !repliesLoaded || !watchStatusLoaded;

  const groupedScreenings = useMemo(() => {
    return screenings.reduce((acc, screening) => {
      const date = new Date(screening.startTime).toLocaleDateString('zh-CN');
      if (!acc[date]) {
        acc[date] = [];
      }
      acc[date].push(screening);
      return acc;
    }, {} as Record<string, ScreeningWithCinema[]>);
  }, [screenings]);

  const normalizedTrailerUrl = useMemo(() => {
    const url = movie?.trailerUrl?.trim();
    if (!url) {
      return '';
    }

    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }

    return url.startsWith('/') ? url : `/${url}`;
  }, [movie?.trailerUrl]);

  const trailerFallbackUrl =
    normalizedTrailerUrl.startsWith('/') && !normalizedTrailerUrl.startsWith('/api/static/')
      ? `/api/static${normalizedTrailerUrl}`
      : normalizedTrailerUrl;

  if (loading) {
    return (
      <div
        className={`${notoSans.className} flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[linear-gradient(130deg,var(--scene-bg-a),var(--scene-bg-b))]`}
      >
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />
      </div>
    );
  }

  if (!movie) {
    return (
      <div
        className={`${notoSans.className} flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[linear-gradient(130deg,var(--scene-bg-a),var(--scene-bg-b))]`}
      >
        <div className="text-center">
          <h1 className={`${notoSerif.className} mb-4 text-3xl text-slate-900`}>电影不存在</h1>
          <Link href="/" className="text-orange-700 transition hover:text-orange-800">
            返回首页
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${notoSans.className} relative isolate min-h-[calc(100vh-4rem)] overflow-hidden bg-[linear-gradient(130deg,var(--scene-bg-a),var(--scene-bg-b))]`}
    >
      <div className="pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-orange-300/20 blur-3xl animate-drift-slower" />
      <div className="pointer-events-none absolute right-0 top-8 h-80 w-80 rounded-full bg-cyan-300/18 blur-3xl animate-drift-slow" />
      <div className="pointer-events-none absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-amber-200/24 blur-3xl animate-drift-slower" />

      <div className="relative mx-auto flex max-w-7xl flex-col px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 rounded-[30px] border border-white/70 bg-white/85 p-6 shadow-[0_30px_90px_-45px_rgba(15,23,42,0.45)] backdrop-blur-xl sm:p-8 animate-rise-in">
        <div className="flex flex-col lg:flex-row gap-8">
          <div className="lg:w-1/3 flex-shrink-0">
            <div className="w-48 lg:w-64 mx-auto">
              <div className="aspect-[2/3]">
                <SmartImage
                  src={movie.posterUrl}
                  alt={movie.title}
                  className="h-full w-full rounded-2xl object-cover shadow-lg"
                  type="poster"
                />
              </div>
            </div>
          </div>

          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--scene-muted)]">
              MOVIE DETAIL
            </p>
            <h1 className={`${notoSerif.className} mb-6 mt-2 text-4xl text-[var(--scene-ink)]`}>{movie.title}</h1>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
              <div className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2">
                <span className="text-sm font-medium text-slate-500">导演:</span>
                <p className="text-base font-medium text-slate-900">{movie.director || '暂无导演'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2">
                <span className="text-sm font-medium text-slate-500">类型:</span>
                <p className="text-base font-medium text-slate-900">{movie.genre || '暂无类型'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2">
                <span className="text-sm font-medium text-slate-500">时长:</span>
                <p className="text-base font-medium text-slate-900">{formatDuration(movie.duration)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2">
                <span className="text-sm font-medium text-slate-500">上映日期:</span>
                <p className="text-base font-medium text-slate-900">{movie.releaseDate || '暂无日期'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2">
                <span className="text-sm font-medium text-slate-500">评分:</span>
                <p className="text-base font-medium text-slate-900">
                  <span className="text-yellow-400">★</span>{' '}
                  {formatWebRating(movie)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2">
                <span className="text-sm font-medium text-slate-500">用户评分:</span>
                <p className="text-base font-medium text-slate-900">
                  {reviewStats.ratedTotal > 0
                    ? `${reviewStats.averageRating.toFixed(1)}（${reviewStats.ratedTotal}人）`
                    : '暂无用户评分'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2">
                <span className="text-sm font-medium text-slate-500">票房:</span>
                <p className="text-base font-medium text-slate-900">
                  {movie.status === 'now_playing'
                    ? formatBoxOffice(movie.boxOffice, { zeroText: '暂无票房数据' })
                    : '即将上映'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2">
                <span className="text-sm font-medium text-slate-500">状态:</span>
                <p className="text-base font-medium text-slate-900">
                  {movie.status === 'now_playing' ? '正在热映' : '即将上映'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 mb-8">
              <button
                type="button"
                onClick={() => void handleToggleWatchStatus('want')}
                disabled={watchActionLoading !== null}
                className={`px-4 py-2 rounded-lg border text-sm font-medium transition ${
                  watchStatus === 'want'
                    ? 'border-orange-300 bg-orange-50 text-orange-700'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                } disabled:opacity-60`}
              >
                {watchStatus === 'want' ? '已想看' : '想看'}
              </button>
              <button
                type="button"
                onClick={() => void handleToggleWatchStatus('watched')}
                disabled={watchActionLoading !== null}
                className={`px-4 py-2 rounded-lg border text-sm font-medium transition ${
                  watchStatus === 'watched'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                } disabled:opacity-60`}
              >
                {watchStatus === 'watched' ? '已看过' : '看过'}
              </button>
              <div className="text-sm text-slate-500">
                想看 {watchStats.wantCount} 人 · 看过 {watchStats.watchedCount} 人
              </div>
            </div>

            <div className="mb-8">
              <h2 className={`${notoSerif.className} mb-3 text-2xl text-slate-900`}>剧情简介</h2>
              <p className="leading-relaxed text-slate-800">{movie.description || '暂无剧情简介'}</p>
            </div>
          </div>
        </div>

        <div className="mt-8">
          <h2 className={`${notoSerif.className} mb-6 text-2xl text-slate-900`}>主要演员</h2>
          {(movie.actors || []).length > 0 ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-8 gap-3">
            {(movie.actors || []).map((actor) => (
              <Link key={actor.id} href={`/actors/${actor.id}`} className="text-center group block">
                <div className="mx-auto mb-2 h-14 w-14 overflow-hidden rounded-full bg-slate-200 ring-2 ring-transparent transition group-hover:ring-orange-300">
                  {actor.avatarUrl ? (
                    <SmartImage
                      src={actor.avatarUrl}
                      alt={actor.name}
                      className="w-full h-full object-cover"
                      type="actor"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-slate-300 text-slate-900">
                      {actor.name.charAt(0)}
                    </div>
                  )}
                </div>
                <p className="truncate text-xs font-medium text-slate-900 transition-colors group-hover:text-orange-700">
                  {actor.name}
                </p>
              </Link>
            ))}
          </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white/80 p-4 text-sm text-slate-500">
              暂无演员信息
            </div>
          )}
        </div>

        <div className="mt-8">
          <h2 className={`${notoSerif.className} mb-4 text-2xl text-slate-900`}>预告片</h2>
          {normalizedTrailerUrl ? (
            <div className="relative mx-auto aspect-video max-w-3xl overflow-hidden rounded-2xl bg-slate-100">
              <div className="absolute inset-0 overflow-hidden rounded-2xl">
                <VideoThumbnail videoUrl={normalizedTrailerUrl} className="w-full h-full object-cover" />
              </div>

              <video
                controls
                className="absolute inset-0 z-10 h-full w-full rounded-2xl bg-transparent"
                preload="metadata"
                playsInline
              >
                <source src={normalizedTrailerUrl} type="video/mp4" />
                <source src={normalizedTrailerUrl} type="video/webm" />
                <source src={normalizedTrailerUrl} type="video/ogg" />
                {trailerFallbackUrl !== normalizedTrailerUrl && (
                  <source src={trailerFallbackUrl} type="video/mp4" />
                )}
                您的浏览器不支持视频播放。
              </video>
            </div>
          ) : (
            <p className="text-center text-slate-500">暂无预告片</p>
          )}
        </div>
      </div>

      <div className="order-3 mb-8 rounded-2xl border border-white/70 bg-white/85 p-6 shadow-[0_26px_70px_-40px_rgba(15,23,42,0.45)] backdrop-blur-xl animate-rise-in-delay">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <div>
            <h2 className={`${notoSerif.className} text-3xl text-slate-900`}>评论</h2>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-sm text-slate-500">用户评分（评论汇总）</div>
              <div className="text-2xl font-bold text-slate-900">
                {reviewStats.ratedTotal > 0 ? reviewStats.averageRating.toFixed(1) : '--'}
              </div>
            </div>
            <div>
              {reviewStats.ratedTotal > 0 ? (
                renderStars(reviewStats.averageRating, 'text-lg')
              ) : (
                <div className="text-sm text-slate-400">暂无评分</div>
              )}
              <div className="text-sm text-slate-500 mt-1">
                {reviewStats.total} 条评论，{reviewStats.ratedTotal} 条有效用户评分
              </div>
            </div>
          </div>
        </div>

        <div className="mb-4">
          <button
            type="button"
            onClick={() => setShowReviewForm((prev) => !prev)}
            className="text-sm px-3 py-1.5 rounded-full border border-orange-300 text-orange-700 hover:bg-orange-50 transition"
          >
            {showReviewForm ? '收起评论框' : '写评论'}
          </button>
        </div>

        {showReviewForm && (
          <div className="border border-slate-200 rounded-2xl p-4 mb-6 bg-slate-50">
            <h3 className={`${notoSerif.className} text-2xl text-slate-900 mb-3`}>写评论</h3>

            <div className="flex flex-col md:flex-row md:items-center gap-3 mb-3">
              <label className="text-sm font-medium text-slate-700">你的评分</label>
              <div className="flex items-center gap-2">
                <select
                  value={reviewForm.rating === null ? '' : String(reviewForm.rating)}
                  onChange={(event) =>
                    setReviewForm((prev) => ({
                      ...prev,
                      rating: event.target.value === '' ? null : Number(event.target.value),
                    }))
                  }
                  className="border border-slate-300 rounded px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-200"
                >
                  <option value="">不评分</option>
                  {[5, 4, 3, 2, 1].map((score) => (
                    <option key={score} value={score}>
                      {score} 星
                    </option>
                  ))}
                </select>
                {reviewForm.rating === null ? (
                  <span className="text-sm text-slate-500">仅发表评论</span>
                ) : (
                  renderStars(reviewForm.rating, 'text-base')
                )}
              </div>
            </div>

            <textarea
              value={reviewForm.content}
              onChange={(event) => setReviewForm((prev) => ({ ...prev, content: event.target.value }))}
              placeholder="写下你的观影感受（5-1000字）"
              maxLength={1000}
              className="w-full min-h-28 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-200"
            />

            <div className="flex items-center justify-between mt-3">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={reviewForm.isSpoiler}
                  onChange={(event) =>
                    setReviewForm((prev) => ({ ...prev, isSpoiler: event.target.checked }))
                  }
                />
                包含剧透
              </label>

              <button
                type="button"
                onClick={() => void handleSubmitReview()}
                disabled={submittingReview}
                className="bg-gradient-to-r from-orange-500 to-amber-500 text-white px-4 py-2 rounded-lg hover:from-orange-600 hover:to-amber-600 transition disabled:opacity-50"
              >
                {submittingReview ? '发布中...' : '发布评论'}
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-900">全部评论</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReviewSort('latest')}
              className={`px-3 py-1.5 rounded text-sm ${
                reviewSort === 'latest'
                  ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              最新
            </button>
            <button
              type="button"
              onClick={() => setReviewSort('hot')}
              className={`px-3 py-1.5 rounded text-sm ${
                reviewSort === 'hot'
                  ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              最热
            </button>
          </div>
        </div>

        {reviews.length === 0 ? (
          <div className="text-center py-10 text-slate-500">暂无评论，来写第一条吧</div>
        ) : (
          <div className="space-y-4">
            {reviews.map((review) => {
              const canDelete = !!user && (user.role === 'admin' || user.id === review.userId);
              const isOwnReview = !!user && user.id === review.userId;
              const isHighlightedReview = highlightedReviewId === review.id;
              const spoilerExpanded = expandedSpoilers.has(review.id);
              const showSpoilerMask = review.isSpoiler && !spoilerExpanded;
              const reviewReplies = repliesByReview[review.id] || [];
              const replyTarget = replyTargets[review.id];
              const replyDraft = replyDrafts[review.id] || '';
              const submittingReply = submittingReplyReviewId === review.id;
              const showReplyForm = visibleReplyForms[review.id] === true;

              return (
                <div
                  id={`review-${review.id}`}
                  key={review.id}
                  className={`scroll-mt-24 border rounded-2xl p-4 transition-colors duration-300 ${
                    isHighlightedReview
                      ? 'border-orange-400 bg-orange-50/90 ring-2 ring-orange-200'
                      : isOwnReview
                        ? 'border-[#392f59]/40 bg-[#392f59]/[0.04]'
                        : 'border-slate-200 bg-white/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-slate-200 overflow-hidden flex items-center justify-center">
                        {review.user?.avatarUrl ? (
                          <SmartImage
                            src={review.user.avatarUrl}
                            alt={review.user.username || '用户头像'}
                            className="w-full h-full object-cover"
                            type="actor"
                          />
                        ) : (
                          <span className="text-sm font-bold text-slate-700">
                            {(review.user?.username || '影迷').charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {review.userId ? (
                            <Link
                              href={`/users/${review.user?.id || review.userId}`}
                              className="font-semibold text-slate-900 hover:text-orange-700 hover:underline"
                            >
                              {review.user?.username || '匿名用户'}
                            </Link>
                          ) : (
                            <span className="font-semibold text-slate-900">
                              {review.user?.username || '匿名用户'}
                            </span>
                          )}
                          {isOwnReview && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-[#392f59] text-white">
                              我的评论
                            </span>
                          )}
                          {typeof review.rating === 'number' ? (
                            <>
                              {renderStars(review.rating, 'text-sm')}
                              <span className="text-xs text-slate-500">{review.rating.toFixed(1)}</span>
                            </>
                          ) : (
                            <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-500">
                              未评分
                            </span>
                          )}
                          {review.isSpoiler && (
                            <span className="text-xs px-2 py-0.5 rounded bg-orange-100 text-orange-700">
                              剧透
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-slate-500 mt-1">
                          {new Date(review.createdAt).toLocaleString('zh-CN')}
                        </div>

                        <div className="mt-3 text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                          {showSpoilerMask ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSpoilers((prev) => {
                                  const next = new Set(prev);
                                  next.add(review.id);
                                  return next;
                                })
                              }
                              className="text-left text-orange-700 bg-orange-50 border border-orange-200 rounded px-3 py-2 hover:bg-orange-100"
                            >
                              该评论包含剧透，点击展开查看
                            </button>
                          ) : (
                            review.content
                          )}
                        </div>

                        <div className="flex items-center gap-3 mt-3">
                          <button
                            type="button"
                            onClick={() => void handleLikeReview(review.id)}
                            disabled={actingReviewId === review.id}
                            className={`text-sm px-2.5 py-1 rounded border ${
                              review.likedByViewer
                                ? 'border-orange-300 text-orange-700 bg-orange-50'
                                : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                            } disabled:opacity-50`}
                          >
                            👍 {review.likes}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleReplyToReview(review)}
                            className="text-sm px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100"
                          >
                            {showReplyForm ? '继续回复' : '回复'}
                          </button>

                          <span className="text-xs text-slate-500">{reviewReplies.length} 条回复</span>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteReview(review.id)}
                              disabled={actingReviewId === review.id}
                              className="text-sm px-2.5 py-1 rounded border border-red-300 text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              删除
                            </button>
                          )}
                        </div>

                        <div className="mt-4 border-t border-slate-100 pt-3 space-y-3">
                          {reviewReplies.length > 0 && (
                            <div className="space-y-2">
                              {reviewReplies.map((reply) => {
                                const canDeleteReply =
                                  !!user && (user.role === 'admin' || user.id === reply.userId);

                                return (
                                  <div
                                    key={reply.id}
                                    className="bg-slate-50 border border-slate-100 rounded-lg px-3 py-2"
                                  >
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2 text-sm flex-wrap">
                                          {reply.userId ? (
                                            <Link
                                              href={`/users/${reply.user?.id || reply.userId}`}
                                              className="font-medium text-slate-900 hover:text-orange-700 hover:underline"
                                            >
                                              {reply.user?.username || '匿名用户'}
                                            </Link>
                                          ) : (
                                            <span className="font-medium text-slate-900">
                                              {reply.user?.username || '匿名用户'}
                                            </span>
                                          )}
                                          {reply.replyToUser && (
                                            <span className="text-slate-500">
                                              回复 @
                                              <Link
                                                href={`/users/${reply.replyToUser.id}`}
                                                className="hover:text-orange-700 hover:underline"
                                              >
                                                {reply.replyToUser.username}
                                              </Link>
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-slate-800 mt-1 whitespace-pre-wrap break-words">
                                          {reply.content}
                                        </div>
                                        <div className="text-xs text-slate-500 mt-1">
                                          {new Date(reply.createdAt).toLocaleString('zh-CN')}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2 flex-shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleReplyToReply(review.id, reply)}
                                          className="text-xs px-2 py-1 rounded border border-slate-300 text-slate-600 hover:bg-slate-100"
                                        >
                                          回复
                                        </button>

                                        {canDeleteReply && (
                                          <button
                                            type="button"
                                            onClick={() => void handleDeleteReply(review.id, reply.id)}
                                            disabled={actingReplyId === reply.id}
                                            className="text-xs px-2 py-1 rounded border border-red-300 text-red-600 hover:bg-red-50 disabled:opacity-50"
                                          >
                                            删除
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {showReplyForm && (
                            <div
                              id={`reply-form-${review.id}`}
                              className="bg-slate-50 border border-slate-200 rounded-lg p-3"
                            >
                              {replyTarget?.username && (
                                <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
                                  <span>正在回复 @{replyTarget.username}</span>
                                  <button
                                    type="button"
                                    onClick={() => clearReplyTarget(review.id)}
                                    className="text-orange-700 hover:underline"
                                  >
                                    取消
                                  </button>
                                </div>
                              )}

                              <textarea
                                value={replyDraft}
                                onChange={(event) =>
                                  setReplyDrafts((prev) => ({
                                    ...prev,
                                    [review.id]: event.target.value,
                                  }))
                                }
                                maxLength={500}
                                placeholder={replyTarget?.username ? `回复 @${replyTarget.username}` : '写一条回复'}
                                className="w-full min-h-20 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-200"
                              />

                              <div className="flex items-center justify-between mt-2">
                                <div className="text-xs text-slate-500">回复内容 1-500 字</div>
                                <button
                                  type="button"
                                  onClick={() => void handleSubmitReply(review.id)}
                                  disabled={submittingReply}
                                  className="bg-gradient-to-r from-orange-500 to-amber-500 text-white text-sm px-3 py-1.5 rounded hover:from-orange-600 hover:to-amber-600 transition disabled:opacity-50"
                                >
                                  {submittingReply ? '回复中...' : '发布回复'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {movie.status === 'now_playing' && (
        <div className="order-2 mb-8 rounded-2xl border border-white/70 bg-white/85 p-6 shadow-[0_26px_70px_-40px_rgba(15,23,42,0.45)] backdrop-blur-xl animate-rise-in-delay">
          <h2 className={`${notoSerif.className} text-3xl text-slate-900 mb-6`}>选择场次</h2>

          {Object.keys(groupedScreenings).length === 0 ? (
            <div className="text-center py-8 text-slate-900">暂无放映场次</div>
          ) : (
            Object.entries(groupedScreenings).map(([date, dateScreenings]) => (
              <div key={date} className="mb-6">
                <h3 className="text-lg font-semibold text-slate-900 mb-4">{date}</h3>
                <div className="space-y-4">
                  {dateScreenings.map((screening) => (
                    <div
                      key={screening.id}
                      className="border border-slate-200 rounded-2xl p-4 hover:border-orange-300 transition bg-white/80"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-6">
                          <div>
                            <span className="text-sm font-medium text-slate-600">时间</span>
                            <p className="font-bold text-lg text-slate-900">
                              {new Date(screening.startTime).toLocaleTimeString('zh-CN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                          <div>
                            <span className="text-sm font-medium text-slate-600">影院</span>
                            <p className="font-bold text-lg text-slate-900">{screening.cinema?.name || '-'}</p>
                            <p className="text-sm font-medium text-slate-900">{screening.cinema?.address || '-'}</p>
                          </div>
                          <div>
                            <span className="text-sm font-medium text-slate-600">影厅</span>
                            <p className="font-bold text-lg text-slate-900">{screening.screenNumber}号厅</p>
                          </div>
                          <div>
                            <span className="text-sm font-medium text-slate-600">价格</span>
                            <p className="font-bold text-lg text-orange-600">¥{screening.price}</p>
                          </div>
                          <div>
                            <span className="text-sm font-medium text-slate-600">余座</span>
                            <p className="font-bold text-lg text-slate-900">
                              {screening.availableSeats}/{screening.totalSeats}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleBuyTicket(screening.id)}
                          disabled={screening.availableSeats === 0}
                          className="bg-gradient-to-r from-orange-500 to-amber-500 text-white px-6 py-2 rounded-lg hover:from-orange-600 hover:to-amber-600 transition disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {screening.availableSeats === 0 ? '已售罄' : '选座购票'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}
      </div>
    </div>
  );
}
