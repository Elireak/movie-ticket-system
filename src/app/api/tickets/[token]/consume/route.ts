import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';
import { getTicketOrderDetailsById } from '@/lib/ticketDetails';
import { parseTicketToken } from '@/lib/ticketToken';

const isConsumableOrderStatus = (status: string): boolean => status === 'paid';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const authResult = await requireAuth(request);
  if (authResult.response) {
    return authResult.response;
  }
  const currentUser = authResult.user;

  if (currentUser.role !== 'cinema' && currentUser.role !== 'admin') {
    return NextResponse.json({ error: '仅影院或管理员可执行核销' }, { status: 403 });
  }

  const { token } = await params;
  const parsedToken = parseTicketToken(token);
  if (!parsedToken.valid) {
    return NextResponse.json(
      { error: parsedToken.reason || '取票码无效' },
      { status: 400 }
    );
  }

  const order = await api.getOrderById(parsedToken.orderId);
  if (!order) {
    return NextResponse.json({ error: '订单不存在或已失效' }, { status: 404 });
  }

  const screening = await api.getScreeningById(order.screeningId);
  if (!screening) {
    return NextResponse.json({ error: '场次不存在或已失效' }, { status: 404 });
  }

  if (currentUser.role === 'cinema') {
    const cinema = await api.getCinemaByUserId(currentUser.id);
    if (!cinema || cinema.id !== screening.cinemaId) {
      return NextResponse.json({ error: '无权核销该影院订单' }, { status: 403 });
    }
  }

  if (order.status === 'ticket_collected') {
    const ticket = await getTicketOrderDetailsById(order.id);
    return NextResponse.json({
      consumed: false,
      alreadyConsumed: true,
      message: '该票已核销，无需重复操作',
      ticket,
    });
  }

  if (!isConsumableOrderStatus(order.status)) {
    return NextResponse.json(
      { error: `当前订单状态为 ${order.status}，不可核销` },
      { status: 400 }
    );
  }

  const updatedOrder = await api.updateOrderStatus(order.id, 'ticket_collected');
  if (!updatedOrder) {
    return NextResponse.json({ error: '核销失败，请稍后重试' }, { status: 500 });
  }

  const ticket = await getTicketOrderDetailsById(updatedOrder.id);
  return NextResponse.json({
    consumed: true,
    message: '核销成功，订单已更新为已取票',
    consumedAt: new Date().toISOString(),
    ticket,
  });
}
