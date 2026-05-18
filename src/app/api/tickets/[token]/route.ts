import { NextResponse } from 'next/server';
import { getTicketOrderDetailsById } from '@/lib/ticketDetails';
import { parseTicketToken } from '@/lib/ticketToken';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const parsedToken = parseTicketToken(token);

  if (!parsedToken.valid) {
    return NextResponse.json(
      { error: parsedToken.reason || '取票码无效' },
      { status: 400 }
    );
  }

  const ticket = await getTicketOrderDetailsById(parsedToken.orderId);
  if (!ticket) {
    return NextResponse.json({ error: '订单不存在或已失效' }, { status: 404 });
  }

  return NextResponse.json({
    ticket,
    tokenIssuedAt: new Date(parsedToken.issuedAt).toISOString(),
    scannedAt: new Date().toISOString(),
  });
}
