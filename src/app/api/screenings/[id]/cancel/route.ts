import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { getAuthenticatedUser } from '@/lib/serverAuth';

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]) => {
  if (isDev) {
    console.log(...args);
  }
};

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    if (!['admin', 'cinema'].includes(currentUser.role)) {
      return NextResponse.json({ error: '无权取消场次' }, { status: 403 });
    }

    const { id: screeningId } = await params;

    // 保留请求体读取，兼容前端透传字段
    await request.json().catch(() => ({}));

    const screenings = await api.getScreenings();
    const screening = screenings.find((item) => item.id === screeningId);

    if (!screening) {
      return NextResponse.json({ error: '场次不存在' }, { status: 404 });
    }

    if (currentUser.role === 'cinema') {
      const ownCinema = await api.getCinemaByUserId(currentUser.id);
      if (!ownCinema || screening.cinemaId !== ownCinema.id) {
        return NextResponse.json({ error: '无权取消该场次' }, { status: 403 });
      }
    }

    if (screening.status === 'cancelled') {
      return NextResponse.json({ error: '场次已经取消' }, { status: 400 });
    }

    const movie = await api.getMovieById(screening.movieId);
    const cinema = await api.getCinemaById(screening.cinemaId);

    if (!movie || !cinema) {
      return NextResponse.json({ error: '关联的电影或影院信息不存在' }, { status: 404 });
    }

    const orders = await api.getOrdersByCinema(screening.cinemaId);
    const screeningOrders = orders.filter(
      (order) =>
        order.screeningId === screeningId &&
        order.status !== 'cancelled' &&
        order.status !== 'refunded'
    );

    let cancelledOrders = 0;
    let refundedAmount = 0;
    let skippedOrders = 0;

    for (const order of screeningOrders) {
      if (order.status === 'completed') {
        debugLog(`跳过已完成订单 ${order.id}，不进行退款`);
        skippedOrders++;
        continue;
      }

      if (order.status === 'paid' || order.status === 'ticket_collected') {
        const refundResult = await api.refundOrder(order.id, 'cinema_cancelled');
        if (refundResult.error) {
          console.error(`退款订单 ${order.id} 失败:`, refundResult.error);
        } else {
          debugLog(`订单 ${order.id} 退款成功`);
          cancelledOrders++;
          refundedAmount += order.totalPrice;
        }
      }
    }

    debugLog(
      `场次取消处理完成：退款 ${cancelledOrders} 个订单，跳过 ${skippedOrders} 个已完成订单，总退款金额 ¥${refundedAmount}`
    );

    await api.sendScreeningCancelledNotification(screeningId, cinema.name, movie.title);
    await api.updateScreening(screeningId, { status: 'cancelled' });

    return NextResponse.json({
      message: '场次取消成功，已通知相关用户并处理退款',
      cancelledOrders,
      skippedOrders,
      refundedAmount,
    });
  } catch (error) {
    console.error('取消场次失败:', error);
    return NextResponse.json({ error: '取消场次失败' }, { status: 500 });
  }
}
