import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]) => {
  if (isDev) {
    console.log(...args);
  }
};

export async function GET(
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

    debugLog('计算退票手续费请求:', {
      operatorId: currentUser.id,
      operatorRole: currentUser.role,
      orderId: id,
    });

    const order = await api.getOrderById(id);
    if (!order) {
      return NextResponse.json({ error: '订单不存在' }, { status: 404 });
    }

    if (currentUser.role === 'customer' && order.userId !== currentUser.id) {
      return NextResponse.json({ error: '无权查看该订单退票信息' }, { status: 403 });
    }

    if (currentUser.role === 'cinema') {
      const [cinema, screeningForCheck] = await Promise.all([
        api.getCinemaByUserId(currentUser.id),
        api.getScreeningById(order.screeningId),
      ]);

      if (!cinema || !screeningForCheck || screeningForCheck.cinemaId !== cinema.id) {
        return NextResponse.json({ error: '无权查看该订单退票信息' }, { status: 403 });
      }
    }

    if (order.status !== 'paid') {
      return NextResponse.json(
        { error: '只有已支付的订单才能计算退票手续费' },
        { status: 400 }
      );
    }

    const screening = await api.getScreeningById(order.screeningId);
    if (!screening) {
      return NextResponse.json({ error: '场次信息不存在' }, { status: 404 });
    }

    const feeInfo = api.calculateRefundFee(screening.startTime);
    const actualRefund = order.totalPrice - feeInfo.fee;

    debugLog('退票手续费计算完成:', {
      orderId: id,
      originalAmount: order.totalPrice,
      fee: feeInfo.fee,
      actualRefund,
    });

    return NextResponse.json({
      orderId: id,
      originalAmount: order.totalPrice,
      refundFee: feeInfo.fee,
      refundFeeDescription: feeInfo.description,
      actualRefund,
      screeningStartTime: screening.startTime,
    });
  } catch (error) {
    console.error('计算退票手续费失败:', error);
    return NextResponse.json({ error: '计算退票手续费失败' }, { status: 500 });
  }
}
