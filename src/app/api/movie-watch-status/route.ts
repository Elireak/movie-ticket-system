import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { MovieWatchStatusType } from '@/types';

const parseStatus = (value: string | null): MovieWatchStatusType | null => {
  if (value === 'want' || value === 'watched') {
    return value;
  }
  return null;
};

export async function GET(request: NextRequest) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    const { searchParams } = new URL(request.url);

    const movieId = searchParams.get('movieId')?.trim() || undefined;
    const userId = searchParams.get('userId')?.trim() || undefined;
    const status = parseStatus(searchParams.get('status'));

    const statuses = await api.getMovieWatchStatuses({
      movieId,
      userId,
      status: status || undefined,
    });

    const [allMovies, allUsers] = await Promise.all([api.getMovies(), api.getUsers()]);
    const movieById = new Map(allMovies.map((movie) => [movie.id, movie]));
    const userById = new Map(allUsers.map((user) => [user.id, user]));

    const payload = statuses
      .map((item) => {
        const movie = movieById.get(item.movieId);
        const user = userById.get(item.userId);
        if (!movie || !user) {
          return null;
        }

        return {
          ...item,
          user: {
            id: user.id,
            username: user.username,
            avatarUrl: user.avatarUrl,
          },
          movie: {
            id: movie.id,
            title: movie.title,
            posterUrl: movie.posterUrl,
            genre: movie.genre,
            status: movie.status,
            releaseDate: movie.releaseDate,
            rating: movie.rating,
            webRating: movie.webRating,
            userRating: movie.userRating,
          },
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    let currentUserStatus: MovieWatchStatusType | null = null;
    if (movieId && currentUser) {
      const fromCurrentSet = statuses.find((item) => item.userId === currentUser.id);
      if (fromCurrentSet) {
        currentUserStatus = fromCurrentSet.status;
      } else {
        const selfStatus = await api.getMovieWatchStatus(currentUser.id, movieId);
        currentUserStatus = selfStatus?.status || null;
      }
    }

    const stats = movieId
      ? {
          wantCount: payload.filter((item) => item.status === 'want').length,
          watchedCount: payload.filter((item) => item.status === 'watched').length,
        }
      : undefined;

    return NextResponse.json({
      statuses: payload,
      stats,
      currentUserStatus,
    });
  } catch (error) {
    console.error('获取想看/看过状态失败:', error);
    return NextResponse.json({ error: '获取想看/看过状态失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({} as Record<string, unknown>));
    const movieId = typeof body.movieId === 'string' ? body.movieId.trim() : '';
    const status = parseStatus(typeof body.status === 'string' ? body.status : null);

    if (!movieId) {
      return NextResponse.json({ error: '缺少 movieId' }, { status: 400 });
    }
    if (!status) {
      return NextResponse.json({ error: 'status 仅支持 want 或 watched' }, { status: 400 });
    }
    if (currentUser.role !== 'customer') {
      return NextResponse.json({ error: '仅普通用户可操作想看/看过状态' }, { status: 403 });
    }

    const movie = await api.getMovieById(movieId);
    if (!movie) {
      return NextResponse.json({ error: '电影不存在' }, { status: 404 });
    }

    const result = await api.toggleMovieWatchStatus(currentUser.id, movieId, status);
    const allMovieStatuses = await api.getMovieWatchStatuses({ movieId });

    return NextResponse.json({
      status: result.status,
      removed: result.removed,
      currentUserStatus: result.status?.status || null,
      stats: {
        wantCount: allMovieStatuses.filter((item) => item.status === 'want').length,
        watchedCount: allMovieStatuses.filter((item) => item.status === 'watched').length,
      },
    });
  } catch (error) {
    console.error('更新想看/看过状态失败:', error);
    return NextResponse.json({ error: '更新想看/看过状态失败' }, { status: 500 });
  }
}
