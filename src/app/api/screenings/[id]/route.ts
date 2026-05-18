import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    const screenings = await api.getScreenings();
    const screening = screenings.find(s => s.id === id);
    
    if (!screening) {
      return NextResponse.json(
        { error: '场次不存在' },
        { status: 404 }
      );
    }

    // 获取电影信息
    const movie = await api.getMovieById(screening.movieId);
    
    const seatsData = await api.getSeatsWithOrders(screening.cinemaId, screening.screenNumber, id);
    // 确保 seats 是数组
    const seats = Array.isArray(seatsData) ? seatsData : [];
    
    return NextResponse.json({
      screening,
      movie,
      seats,
    });
  } catch {
    return NextResponse.json(
      { error: '获取座位信息失败',
        screening: null,
        seats: [] // 确保总是返回数组
      },
      { status: 500 }
    );
  }
}
