import { api } from '@/lib/data';
import { Order, Seat } from '@/types';

export const orderStatusTextMap: Record<Order['status'], string> = {
  pending: '待支付',
  paid: '已支付',
  ticket_collected: '已取票',
  cancelled: '已退票',
  refunded: '已退票',
  completed: '已完成',
};

export const isTicketUsableStatus = (status: Order['status']): boolean =>
  status === 'paid' || status === 'ticket_collected' || status === 'completed';

const formatSeatLabels = (seats: Seat[]): string[] => {
  if (!Array.isArray(seats)) {
    return [];
  }

  return seats
    .map((seat) => `${seat.row}${seat.number}座`)
    .sort((a, b) => a.localeCompare(b, 'zh-CN'));
};

export type TicketOrderDetails = {
  orderId: string;
  orderStatus: Order['status'];
  orderStatusText: string;
  ticketUsable: boolean;
  totalPrice: number;
  paymentMethod?: string;
  movieTitle: string;
  moviePosterUrl: string;
  movieDuration: number;
  cinemaName: string;
  cinemaAddress: string;
  screenNumber: number;
  startTime: string;
  endTime: string;
  seatLabels: string[];
  createdAt: string;
  updatedAt: string;
};

export const getTicketOrderDetailsById = async (
  orderId: string
): Promise<TicketOrderDetails | null> => {
  await api.refreshDataFromStore();

  const order = await api.getOrderById(orderId);
  if (!order) {
    return null;
  }

  const screening = await api.getScreeningById(order.screeningId);
  if (!screening) {
    return null;
  }

  const [movie, cinema] = await Promise.all([
    api.getMovieById(screening.movieId),
    api.getCinemaById(screening.cinemaId),
  ]);

  if (!movie || !cinema) {
    return null;
  }

  const startTime =
    screening.startTime instanceof Date
      ? screening.startTime
      : new Date(screening.startTime);

  if (Number.isNaN(startTime.getTime())) {
    return null;
  }

  const endTime = new Date(startTime.getTime() + movie.duration * 60 * 1000);

  return {
    orderId: order.id,
    orderStatus: order.status,
    orderStatusText: orderStatusTextMap[order.status] || '未知状态',
    ticketUsable: isTicketUsableStatus(order.status),
    totalPrice: order.totalPrice,
    paymentMethod: order.paymentMethod,
    movieTitle: movie.title,
    moviePosterUrl: movie.posterUrl,
    movieDuration: movie.duration,
    cinemaName: cinema.name,
    cinemaAddress: cinema.address,
    screenNumber: screening.screenNumber,
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    seatLabels: formatSeatLabels(order.seats || []),
    createdAt: new Date(order.createdAt).toISOString(),
    updatedAt: new Date(order.updatedAt).toISOString(),
  };
};
