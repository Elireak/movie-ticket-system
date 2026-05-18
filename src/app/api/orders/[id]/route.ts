import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]) => {
  if (isDev) {
    console.log(...args);
  }
};

export async function PUT(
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
    const { status } = await request.json();

    debugLog('更新订单状态请求:', {
      operatorId: currentUser.id,
      operatorRole: currentUser.role,
      orderId: id,
      status,
    });

    const validStatuses = [
      'pending',
      'paid',
      'cancelled',
      'ticket_collected',
      'refunded',
      'completed',
    ];

    if (!validStatuses.includes(status)) {
      return NextResponse.json({ error: '无效的订单状态' }, { status: 400 });
    }

    const order = await api.getOrderById(id);
    if (!order) {
      return NextResponse.json({ error: '订单不存在' }, { status: 404 });
    }

    if (currentUser.role === 'customer') {
      return NextResponse.json({ error: '无权更新订单状态' }, { status: 403 });
    }

    if (currentUser.role === 'cinema') {
      const [cinema, screening] = await Promise.all([
        api.getCinemaByUserId(currentUser.id),
        api.getScreeningById(order.screeningId),
      ]);

      if (!cinema || !screening || screening.cinemaId !== cinema.id) {
        return NextResponse.json({ error: '无权操作该订单' }, { status: 403 });
      }

      if (status !== 'ticket_collected') {
        return NextResponse.json(
          { error: '影院账号仅允许将订单更新为已取票' },
          { status: 403 }
        );
      }
    }

    const updatedOrder = await api.updateOrderStatus(id, status);
    if (!updatedOrder) {
      return NextResponse.json({ error: '订单不存在' }, { status: 404 });
    }

    debugLog('订单状态更新成功:', {
      orderId: updatedOrder.id,
      status: updatedOrder.status,
    });

    return NextResponse.json(updatedOrder);
  } catch (error) {
    console.error('更新订单状态失败:', error);
    return NextResponse.json({ error: '更新订单状态失败' }, { status: 500 });
  }
}
