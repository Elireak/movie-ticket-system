import { NextRequest, NextResponse } from 'next/server';
import { sanitizeUser } from '@/lib/auth';
import { api } from '@/lib/data';
import { requireRole } from '@/lib/serverAuth';

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireRole(request, ['admin']);
    if (authResult.response) {
      return authResult.response;
    }

    const { cinemaId, status, rejectionReason } = (await request.json()) as {
      cinemaId?: string;
      status?: 'approved' | 'rejected';
      rejectionReason?: string;
    };

    if (!cinemaId || !status || !['approved', 'rejected'].includes(status)) {
      return NextResponse.json({ error: '参数错误' }, { status: 400 });
    }

    if (status === 'rejected' && !rejectionReason?.trim()) {
      return NextResponse.json({ error: '拒绝审核时必须提供拒绝原因' }, { status: 400 });
    }

    const cinema = await api.updateCinemaVerification(
      cinemaId,
      status,
      rejectionReason?.trim()
    );

    if (!cinema) {
      return NextResponse.json({ error: '影院不存在' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: status === 'approved' ? '审核通过' : '审核已拒绝',
      cinema,
    });
  } catch (error) {
    console.error('影院审核失败:', error);
    return NextResponse.json({ error: '审核失败' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireRole(request, ['admin']);
    if (authResult.response) {
      return authResult.response;
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');

    if (status && !['pending', 'approved', 'rejected'].includes(status)) {
      return NextResponse.json({ error: '状态参数错误' }, { status: 400 });
    }

    const cinemas = await api.getCinemas();
    const filteredCinemas = status
      ? cinemas.filter((cinema) => cinema.verificationStatus === status)
      : cinemas;

    const cinemasWithUser = await Promise.all(
      filteredCinemas.map(async (cinema) => {
        const user = await api.getUserById(cinema.userId);
        return {
          ...cinema,
          user: user ? sanitizeUser(user) : null,
        };
      })
    );

    return NextResponse.json({
      success: true,
      cinemas: cinemasWithUser,
    });
  } catch (error) {
    console.error('获取影院审核列表失败:', error);
    return NextResponse.json({ error: '获取审核列表失败' }, { status: 500 });
  }
}
