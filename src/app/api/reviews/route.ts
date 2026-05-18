import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { getAuthenticatedUser } from '@/lib/serverAuth';

type ReviewSort = 'latest' | 'hot';

const normalizeSort = (sortValue: string | null): ReviewSort =>
  sortValue === 'hot' ? 'hot' : 'latest';

const toSafeContent = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

const toSafeRating = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  return Number(value);
};

export async function GET(request: NextRequest) {
  try {
    const currentUser = await getAuthenticatedUser(request);

    const { searchParams } = new URL(request.url);
    const movieId = searchParams.get('movieId') || undefined;
    const userId = searchParams.get('userId') || undefined;
    const sort = normalizeSort(searchParams.get('sort'));

    const viewerId = currentUser?.id;

    const movieReviews = await api.getReviews(movieId);
    const rawReviews = userId
      ? movieReviews.filter((review) => review.userId === userId)
      : movieReviews;
    const users = await api.getUsers();

    const reviewsWithUser = rawReviews.map((review) => {
      const author = users.find((user) => user.id === review.userId);
      return {
        ...review,
        user: author
          ? {
              id: author.id,
              username: author.username,
              avatarUrl: author.avatarUrl,
            }
          : null,
        likedByViewer: viewerId ? review.likedUserIds.includes(viewerId) : false,
      };
    });

    const sortedReviews = [...reviewsWithUser].sort((a, b) => {
      if (sort === 'hot') {
        if (b.likes !== a.likes) {
          return b.likes - a.likes;
        }
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const total = rawReviews.length;
    const ratedReviews = rawReviews.filter(
      (review) => typeof review.rating === 'number' && Number.isFinite(review.rating)
    );
    const ratedTotal = ratedReviews.length;
    const averageRating =
      ratedTotal > 0
        ? Math.round(
            (ratedReviews.reduce((sum, review) => sum + Number(review.rating), 0) / ratedTotal) *
              10
          ) / 10
        : 0;

    const ratingDistribution = [5, 4, 3, 2, 1].map((score) => ({
      score,
      count: ratedReviews.filter((review) => Math.round(Number(review.rating)) === score).length,
    }));

    return NextResponse.json({
      reviews: sortedReviews,
      stats: {
        total,
        ratedTotal,
        averageRating,
        ratingDistribution,
      },
    });
  } catch (error) {
    console.error('获取评论列表失败:', error);
    return NextResponse.json(
      { error: '获取评论列表失败', reviews: [], stats: { total: 0, averageRating: 0 } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    if (currentUser.role !== 'customer') {
      return NextResponse.json({ error: '仅普通用户可发表评论' }, { status: 403 });
    }

    const body = await request.json();
    const movieId = typeof body.movieId === 'string' ? body.movieId : '';
    const userId = currentUser.id;
    const rating = toSafeRating(body.rating);
    const content = toSafeContent(body.content);
    const isSpoiler = Boolean(body.isSpoiler);

    if (!movieId || !userId) {
      return NextResponse.json({ error: '缺少 movieId 或 userId' }, { status: 400 });
    }

    if (rating !== null && (!Number.isFinite(rating) || rating < 1 || rating > 5)) {
      return NextResponse.json({ error: '评分必须在 1 到 5 之间' }, { status: 400 });
    }

    if (content.length < 5 || content.length > 1000) {
      return NextResponse.json({ error: '评论内容长度需在 5 到 1000 个字符之间' }, { status: 400 });
    }

    const movie = await api.getMovieById(movieId);
    if (!movie) {
      return NextResponse.json({ error: '电影不存在' }, { status: 404 });
    }

    const existing = await api.getReviewByMovieAndUser(movieId, userId);
    if (existing) {
      return NextResponse.json(
        { error: '你已评论过这部电影，请勿重复提交' },
        { status: 409 }
      );
    }

    const created = await api.createReview({
      movieId,
      userId,
      rating,
      content,
      isSpoiler,
    });

    return NextResponse.json(
      {
        review: {
          ...created,
          user: {
            id: currentUser.id,
            username: currentUser.username,
            avatarUrl: currentUser.avatarUrl,
          },
          likedByViewer: false,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('创建评论失败:', error);
    return NextResponse.json({ error: '创建评论失败' }, { status: 500 });
  }
}
