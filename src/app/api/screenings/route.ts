import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { Screening } from '@/types';

const getCinemaIdByUserId = async (userId: string): Promise<string | null> => {
  const cinema = await api.getCinemaByUserId(userId);
  return cinema?.id || null;
};

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const cinemaId = searchParams.get('cinemaId');
    const movieId = searchParams.get('movieId');

    const screeningsData = await api.getScreenings(movieId || undefined, cinemaId || undefined);
    const screenings = Array.isArray(screeningsData) ? screeningsData : [];

    const cinemasData = await api.getCinemas();
    const cinemas = Array.isArray(cinemasData) ? cinemasData : [];

    const moviesData = await api.getMovies();
    const movies = Array.isArray(moviesData) ? moviesData : [];

    const screeningsWithDetails = screenings.map((screening) => {
      const cinema = cinemas.find((item) => item.id === screening.cinemaId);
      const movie = movies.find((item) => item.id === screening.movieId);
      return {
        ...screening,
        cinema: cinema || null,
        movie: movie || null,
      };
    });

    return NextResponse.json(screeningsWithDetails);
  } catch {
    return NextResponse.json(
      { error: '获取场次信息失败', screenings: [] },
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

    if (!['admin', 'cinema'].includes(currentUser.role)) {
      return NextResponse.json({ error: '无权创建场次' }, { status: 403 });
    }

    const screeningData = (await request.json()) as Omit<Screening, 'id' | 'createdAt' | 'updatedAt'>;

    if (currentUser.role === 'cinema') {
      const ownCinemaId = await getCinemaIdByUserId(currentUser.id);
      if (!ownCinemaId) {
        return NextResponse.json({ error: '影院不存在' }, { status: 404 });
      }

      if (screeningData.cinemaId && screeningData.cinemaId !== ownCinemaId) {
        return NextResponse.json({ error: '无权创建其他影院场次' }, { status: 403 });
      }

      screeningData.cinemaId = ownCinemaId;
    }

    const newScreening = await api.addScreening(screeningData);

    const cinemasData = await api.getCinemas();
    const cinemas = Array.isArray(cinemasData) ? cinemasData : [];
    const moviesData = await api.getMovies();
    const movies = Array.isArray(moviesData) ? moviesData : [];

    const cinema = cinemas.find((item) => item.id === newScreening.cinemaId);
    const movie = movies.find((item) => item.id === newScreening.movieId);

    return NextResponse.json({
      ...newScreening,
      cinema: cinema || null,
      movie: movie || null,
    });
  } catch (error) {
    console.error('创建场次失败:', error);
    const errorMessage = error instanceof Error ? error.message : '创建场次失败';
    return NextResponse.json({ error: errorMessage }, { status: 400 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    if (!['admin', 'cinema'].includes(currentUser.role)) {
      return NextResponse.json({ error: '无权修改场次' }, { status: 403 });
    }

    const { id, ...updateData } = (await request.json()) as {
      id?: string;
      cinemaId?: string;
      [key: string]: unknown;
    };

    if (!id) {
      return NextResponse.json({ error: '场次ID不能为空' }, { status: 400 });
    }

    const screenings = await api.getScreenings();
    const target = screenings.find((item) => item.id === id);

    if (!target) {
      return NextResponse.json({ error: '场次不存在' }, { status: 404 });
    }

    if (currentUser.role === 'cinema') {
      const ownCinemaId = await getCinemaIdByUserId(currentUser.id);
      if (!ownCinemaId || target.cinemaId !== ownCinemaId) {
        return NextResponse.json({ error: '无权修改该场次' }, { status: 403 });
      }

      if (updateData.cinemaId && updateData.cinemaId !== ownCinemaId) {
        return NextResponse.json({ error: '无权变更到其他影院' }, { status: 403 });
      }

      updateData.cinemaId = ownCinemaId;
    }

    const updatedScreening = await api.updateScreening(id, updateData as Partial<Screening>);

    if (!updatedScreening) {
      return NextResponse.json({ error: '场次不存在' }, { status: 404 });
    }

    return NextResponse.json(updatedScreening);
  } catch (error) {
    console.error('更新场次失败:', error);
    const errorMessage = error instanceof Error ? error.message : '更新场次失败';
    return NextResponse.json({ error: errorMessage }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    if (!['admin', 'cinema'].includes(currentUser.role)) {
      return NextResponse.json({ error: '无权删除场次' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '场次ID不能为空' }, { status: 400 });
    }

    const screenings = await api.getScreenings();
    const target = screenings.find((item) => item.id === id);

    if (!target) {
      return NextResponse.json({ error: '场次不存在' }, { status: 404 });
    }

    if (currentUser.role === 'cinema') {
      const ownCinemaId = await getCinemaIdByUserId(currentUser.id);
      if (!ownCinemaId || target.cinemaId !== ownCinemaId) {
        return NextResponse.json({ error: '无权删除该场次' }, { status: 403 });
      }
    }

    const deleted = await api.deleteScreening(id);

    if (!deleted) {
      return NextResponse.json({ error: '场次不存在' }, { status: 404 });
    }

    return NextResponse.json({ message: '场次删除成功' });
  } catch (error) {
    console.error('删除场次失败:', error);
    return NextResponse.json({ error: '删除场次失败' }, { status: 500 });
  }
}
