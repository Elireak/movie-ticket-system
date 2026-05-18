import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const verified = searchParams.get('verified') === 'true';

    // 确保获取到的是数组
    const cinemas = await api.getCinemas(verified);
    const cinemasArray = Array.isArray(cinemas) ? cinemas : [];

    // 获取用户信息
    const cinemasWithUsers = await Promise.all(
      cinemasArray.map(async (cinema) => {
        try {
          const user = await api.getUserById(cinema.userId);
          return { ...cinema, user: user ? { ...user, password: undefined } : undefined };
        } catch (error) {
          console.error('获取影院用户信息失败:', cinema.id, error);
          return { ...cinema, user: undefined };
        }
      })
    );

    return NextResponse.json({
      success: true,
      cinemas: cinemasWithUsers,
    });
  } catch (error) {
    console.error('获取影院列表失败:', error);
    return NextResponse.json({
      success: false,
      error: '获取影院列表失败',
      cinemas: [], // 确保总是返回数组
    }, { status: 500 });
  }
}