import Link from 'next/link';
import TicketConsumePanel from '@/components/TicketConsumePanel';
import TicketPosterImage from '@/components/TicketPosterImage';
import { getTicketOrderDetailsById } from '@/lib/ticketDetails';
import { parseTicketToken } from '@/lib/ticketToken';

export const dynamic = 'force-dynamic';

const formatDateTime = (value: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '未知时间';
  }
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getPosterSrc = (posterUrl: string): string => {
  if (!posterUrl) {
    return '/poster_1_1766653241303_originpost.webp';
  }

  if (posterUrl.startsWith('http://') || posterUrl.startsWith('https://')) {
    return posterUrl;
  }

  const normalized = posterUrl.replace(/^\/+/, '');
  if (normalized.startsWith('uploads/')) {
    return `/api/${normalized}`;
  }

  return `/${normalized}`;
};

const InvalidTicket = ({ title, desc }: { title: string; desc: string }) => (
  <div className="mx-auto max-w-lg rounded-lg bg-white p-8 shadow-lg">
    <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
    <p className="mt-3 text-gray-600">{desc}</p>
    <Link
      href="/"
      className="mt-6 inline-flex rounded-md bg-[#392f59] px-4 py-2 text-sm font-semibold text-white hover:bg-[#4a3f6b]"
    >
      返回首页
    </Link>
  </div>
);

export default async function TicketDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ consume?: string }>;
}) {
  const { token } = await params;
  const resolvedSearchParams = await searchParams;
  const autoConsume = resolvedSearchParams.consume === '1';
  const parsedToken = parseTicketToken(token);

  if (!parsedToken.valid) {
    return (
      <main className="min-h-screen bg-gray-50 px-4 py-10">
        <InvalidTicket title="取票码无效" desc={parsedToken.reason || '该二维码无法识别'} />
      </main>
    );
  }

  const ticket = await getTicketOrderDetailsById(parsedToken.orderId);
  if (!ticket) {
    return (
      <main className="min-h-screen bg-gray-50 px-4 py-10">
        <InvalidTicket title="订单不存在" desc="该取票码对应的订单不存在或已失效" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-3xl rounded-lg bg-white p-6 shadow-lg sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row">
          <div className="h-48 w-36 flex-shrink-0 overflow-hidden rounded-md bg-gray-100">
            <TicketPosterImage
              src={getPosterSrc(ticket.moviePosterUrl)}
              alt={ticket.movieTitle}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-gray-900">{ticket.movieTitle}</h1>
            <p className="mt-2 text-sm text-gray-500">订单号：{ticket.orderId}</p>
            <div className="mt-3">
              <span
                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                  ticket.ticketUsable
                    ? 'bg-green-100 text-green-700'
                    : 'bg-red-100 text-red-700'
                }`}
              >
                {ticket.orderStatusText}
                {ticket.ticketUsable ? '（可取票）' : '（不可取票）'}
              </span>
            </div>
            <p className="mt-3 text-sm text-gray-700">
              放映时间：{formatDateTime(ticket.startTime)} - {formatDateTime(ticket.endTime)}
            </p>
            <p className="mt-1 text-sm text-gray-700">
              影院：{ticket.cinemaName}（{ticket.screenNumber}号厅）
            </p>
            <p className="mt-1 text-sm text-gray-700">座位：{ticket.seatLabels.join('、') || '暂无'}</p>
            <p className="mt-1 text-sm text-gray-700">票价：¥{ticket.totalPrice.toFixed(2)}</p>
          </div>
        </div>

        <div className="mt-6 rounded-lg border border-gray-200 bg-gray-50 p-4">
          <h2 className="text-sm font-semibold text-gray-800">订单详细信息</h2>
          <div className="mt-3 space-y-2 text-sm text-gray-700">
            <div>影院地址：{ticket.cinemaAddress}</div>
            <div>影片时长：{ticket.movieDuration} 分钟</div>
            <div>支付方式：{ticket.paymentMethod || '余额支付'}</div>
            <div>下单时间：{formatDateTime(ticket.createdAt)}</div>
            <div>更新时间：{formatDateTime(ticket.updatedAt)}</div>
          </div>
        </div>

        <p className="mt-5 text-xs text-gray-500">
          提示：请在影院检票处出示本页或对应二维码。订单状态变更后，本页信息会实时更新。
        </p>

        <TicketConsumePanel
          token={token}
          orderId={ticket.orderId}
          initialOrderStatus={ticket.orderStatus}
          autoConsume={autoConsume}
        />
      </div>
    </main>
  );
}
