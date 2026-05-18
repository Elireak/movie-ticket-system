import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireRole } from '@/lib/serverAuth';
import type { Movie } from '@/types';

type MovieWritePayload = Partial<Omit<Movie, 'id' | 'createdAt' | 'updatedAt'>>;

const isObjectPayload = (value: unknown): value is MovieWritePayload =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getMovieTitle = (payload: MovieWritePayload): string =>
  typeof payload.title === 'string' ? payload.title.trim() : '';

export async function GET() {
  try {
    const [movies, allReviews] = await Promise.all([api.getMovies(), api.getReviews()]);

    const userRatingStats = new Map<string, { sum: number; count: number }>();
    for (const review of allReviews) {
      if (typeof review.rating !== 'number' || !Number.isFinite(review.rating)) {
        continue;
      }

      const existing = userRatingStats.get(review.movieId) || { sum: 0, count: 0 };
      existing.sum += Number(review.rating);
      existing.count += 1;
      userRatingStats.set(review.movieId, existing);
    }

    const moviesWithActors = movies.map((movie) => ({
      ...movie,
      webRating: movie.rating,
      userRating:
        (userRatingStats.get(movie.id)?.count || 0) > 0
          ? Math.round(
              ((userRatingStats.get(movie.id)?.sum || 0) /
                (userRatingStats.get(movie.id)?.count || 1)) *
                10
            ) / 10
          : null,
      userRatingCount: userRatingStats.get(movie.id)?.count || 0,
      actors: (movie.actors || []).map((actor) => ({
        id: actor.id,
        name: actor.name,
        avatarUrl:
          actor.avatarUrl && actor.avatarUrl.includes('avatar_1_1766652861291_origin.jpg')
            ? 'origin.jpg'
            : actor.avatarUrl || 'origin.jpg',
        bio: actor.bio,
      })),
    }));
    return NextResponse.json(moviesWithActors);
  } catch {
    return NextResponse.json({ error: '获取电影列表失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireRole(request, ['admin'], {
      forbiddenMessage: '仅管理员可添加电影',
    });
    if (authResult.response) {
      return authResult.response;
    }

    const body = await request.json();
    if (!isObjectPayload(body)) {
      return NextResponse.json({ error: '电影数据格式不正确' }, { status: 400 });
    }

    const movieData = body;
    if (!getMovieTitle(movieData)) {
      return NextResponse.json({ error: '电影名称不能为空' }, { status: 400 });
    }

    const newMovie = await api.addMovie(movieData);
    return NextResponse.json(newMovie);
  } catch (error) {
    console.error('添加电影失败:', error);
    return NextResponse.json({ error: '添加电影失败' }, { status: 500 });
  }
}
