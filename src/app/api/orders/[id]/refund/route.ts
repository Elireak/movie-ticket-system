import { NextRequest, NextResponse } from 'next/server';
import { sanitizeUser } from '@/lib/auth';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]) => {
  if (isDev) {
    console.log(...args);
  }
};

type RefundReason = 'cinema_cancelled' | 'customer_request';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.response) {
      return authResult.response;
    }
    const currentUser = authResult.user;

    const { id } = await params;
    const payload = (await request.json().catch(() => ({}))) as {
      reason?: RefundReason;
    };
    const { reason } = payload;

    debugLog('退款请求:', {
      operatorId: currentUser.id,
      operatorRole: currentUser.role,
      orderId: id,
      reason,
    });

    const validReasons: RefundReason[] = ['cinema_cancelled', 'customer_request'];
    if (reason && !validReasons.includes(reason)) {
      return NextResponse.json({ error: '无效的退款原因' }, { status: 400 });
    }

    const order = await api.getOrderById(id);
    if (!order) {
      return NextResponse.json({ error: '订单不存在' }, { status: 404 });
    }

    let resolvedReason: RefundReason | undefined = reason;

    if (currentUser.role === 'customer') {
      if (order.userId !== currentUser.id) {
        return NextResponse.json({ error: '无权退其他用户订单' }, { status: 403 });
      }
      if (reason && reason !== 'customer_request') {
        return NextResponse.json({ error: '普通用户只能发起用户退票' }, { status: 403 });
      }
      resolvedReason = 'customer_request';
    }

    if (currentUser.role === 'cinema') {
      const [cinema, screening] = await Promise.all([
        api.getCinemaByUserId(currentUser.id),
        api.getScreeningById(order.screeningId),
      ]);

      if (!cinema || !screening || screening.cinemaId !== cinema.id) {
        return NextResponse.json({ error: '无权操作该订单' }, { status: 403 });
      }

      if (reason && reason !== 'cinema_cancelled') {
        return NextResponse.json({ error: '影院仅能发起场次取消退款' }, { status: 403 });
      }
      resolvedReason = 'cinema_cancelled';
    }

    const result = await api.refundOrder(id, resolvedReason);
    if (!result.order || !result.user) {
      const status = result.error === '订单不存在' ? 404 : 400;
      return NextResponse.json({ error: result.error || '退款失败' }, { status });
    }

    debugLog('退款成功:', {
      orderId: result.order.id,
      orderStatus: result.order.status,
      userNewBalance: result.user.balance,
    });

    return NextResponse.json({
      order: result.order,
      user: sanitizeUser(result.user),
      message: '退款成功',
    });
  } catch (error) {
    console.error('退款处理失败:', error);
    const errorMessage = error instanceof Error ? error.message : '退款处理失败';
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
