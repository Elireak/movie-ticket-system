import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireRole } from '@/lib/serverAuth';
import type { Movie } from '@/types';

type MovieWritePayload = Partial<Omit<Movie, 'id' | 'createdAt' | 'updatedAt'>>;

const isObjectPayload = (value: unknown): value is MovieWritePayload =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getMovieTitle = (payload: MovieWritePayload): string =>
  typeof payload.title === 'string' ? payload.title.trim() : '';

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]) => {
  if (isDev) {
    console.log(...args);
  }
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let movie = await api.getMovieById(id);

    if (!movie) {
      return NextResponse.json({ error: '电影不存在' }, { status: 404 });
    }

    const movieReviews = await api.getReviews(id);
    const ratedReviews = movieReviews.filter(
      (review) => typeof review.rating === 'number' && Number.isFinite(review.rating)
    );
    const userRatingCount = ratedReviews.length;
    const userRating =
      userRatingCount > 0
        ? Math.round(
            (ratedReviews.reduce((sum, review) => sum + Number(review.rating), 0) /
              userRatingCount) *
              10
          ) / 10
        : null;

    const movieActors = movie.actors || [];
    debugLog('原始演员头像:', movieActors.map((item) => item.avatarUrl));
    movie = {
      ...movie,
      webRating: movie.rating,
      userRating,
      userRatingCount,
      actors: movieActors.map((actor) => ({
        ...actor,
        avatarUrl:
          actor.avatarUrl && actor.avatarUrl.includes('avatar_1_1766652861291_origin.jpg')
            ? 'origin.jpg'
            : actor.avatarUrl || 'origin.jpg',
      })),
    };
    debugLog('更新后演员头像:', movie.actors.map((item) => item.avatarUrl));

    return NextResponse.json(movie);
  } catch (error) {
    console.error('获取电影详情失败:', error);
    return NextResponse.json({ error: '获取电影详情失败' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireRole(request, ['admin'], {
      forbiddenMessage: '仅管理员可更新电影',
    });
    if (authResult.response) {
      return authResult.response;
    }

    const { id: movieId } = await params;
    const body = await request.json();
    if (!isObjectPayload(body)) {
      return NextResponse.json({ error: '电影数据格式不正确' }, { status: 400 });
    }

    const updatedData = body;
    if ('title' in updatedData && !getMovieTitle(updatedData)) {
      return NextResponse.json({ error: '电影名称不能为空' }, { status: 400 });
    }

    const updatedMovie = await api.updateMovie(movieId, updatedData);
    if (!updatedMovie) {
      return NextResponse.json({ error: '电影不存在' }, { status: 404 });
    }

    return NextResponse.json(updatedMovie);
  } catch (error) {
    console.error('更新电影失败:', error);
    return NextResponse.json({ error: '更新电影失败' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireRole(request, ['admin'], {
      forbiddenMessage: '仅管理员可删除电影',
    });
    if (authResult.response) {
      return authResult.response;
    }

    const { id: movieId } = await params;

    const deleted = await api.deleteMovie(movieId);
    if (!deleted) {
      return NextResponse.json({ error: '电影不存在' }, { status: 404 });
    }

    return NextResponse.json({ message: '电影删除成功' }, { status: 200 });
  } catch (error) {
    console.error('删除电影失败:', error);
    return NextResponse.json({ error: '删除电影失败' }, { status: 500 });
  }
}
