import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { getTicketOrderDetailsById } from '@/lib/ticketDetails';
import { parseTicketToken } from '@/lib/ticketToken';

export async function GET(
  request: Request,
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

  const ticketUrl = new URL(
    `/tickets/${encodeURIComponent(token)}?consume=1`,
    request.url
  ).toString();

  const qrSvg = await QRCode.toString(ticketUrl, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 320,
  });

  return new NextResponse(qrSvg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
