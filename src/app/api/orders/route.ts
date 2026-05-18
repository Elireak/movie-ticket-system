import { NextRequest, NextResponse } from 'next/server';
import { sanitizeUser } from '@/lib/auth';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';
import { isTicketUsableStatus } from '@/lib/ticketDetails';
import { createTicketToken } from '@/lib/ticketToken';
import { Order } from '@/types';

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]) => {
  if (isDev) {
    console.log(...args);
  }
};

const debugWarn = (...args: unknown[]) => {
  if (isDev) {
    console.warn(...args);
  }
};

type BasicUserInfo = {
  id: string;
  username: string;
};

type OrderWithUser = Order & {
  user?: BasicUserInfo | null;
};

type OrderScope =
  | { type: 'all' }
  | { type: 'user'; userId: string }
  | { type: 'cinema'; cinemaId: string };

const getOrdersByScope = async (scope: OrderScope): Promise<Order[]> => {
  if (scope.type === 'user') {
    const orders = await api.getOrdersByUserId(scope.userId);
    return Array.isArray(orders) ? orders : [];
  }

  if (scope.type === 'cinema') {
    const orders = await api.getOrdersByCinema(scope.cinemaId);
    return Array.isArray(orders) ? orders : [];
  }

  const orders = await api.getOrders();
  return Array.isArray(orders) ? orders : [];
};

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.response) {
      return authResult.response;
    }
    const currentUser = authResult.user;

    const { searchParams } = new URL(request.url);

    let scope: OrderScope = { type: 'all' };

    if (currentUser.role === 'customer') {
      scope = { type: 'user', userId: currentUser.id };
    } else if (currentUser.role === 'cinema') {
      const cinema = await api.getCinemaByUserId(currentUser.id);
      if (!cinema) {
        return NextResponse.json([]);
      }

      scope = { type: 'cinema', cinemaId: cinema.id };
    } else {
      const requestedUserId = searchParams.get('userId');
      const requestedCinemaId = searchParams.get('cinemaId');

      if (requestedUserId) {
        scope = { type: 'user', userId: requestedUserId };
      } else if (requestedCinemaId) {
        scope = { type: 'cinema', cinemaId: requestedCinemaId };
      }
    }

    debugLog('API /api/orders scope:', scope, 'currentUser:', {
      id: currentUser.id,
      role: currentUser.role,
    });

    const [screenings, movies, users, cinemas] = await Promise.all([
      api.getScreenings(),
      api.getMovies(),
      api.getUsers(),
      api.getCinemas(),
    ]);

    debugLog(
      'Loaded data - screenings:',
      screenings.length,
      'movies:',
      movies.length,
      'users:',
      users.length,
      'cinemas:',
      cinemas.length
    );

    const orders = await getOrdersByScope(scope);

    // 自动把已放映完成的订单状态改成 completed
    const now = new Date();
    for (const order of orders) {
      try {
        if (!['paid', 'ticket_collected'].includes(order.status)) {
          continue;
        }

        const screening = screenings.find((item) => item.id === order.screeningId);
        const movie = screening
          ? movies.find((item) => item.id === screening.movieId)
          : undefined;

        if (!screening || !movie) {
          continue;
        }

        const startTime =
          screening.startTime instanceof Date
            ? screening.startTime
            : new Date(screening.startTime);
        const endTime = new Date(startTime.getTime() + movie.duration * 60000);

        if (now > endTime) {
          await api.updateOrderStatus(order.id, 'completed');
        }
      } catch (error) {
        console.error('自动更新订单状态失败:', { orderId: order.id, error });
      }
    }

    const updatedOrders = await getOrdersByScope(scope);

    const ordersWithDetails = updatedOrders.map((order) => {
      try {
        const screening = screenings.find((item) => item.id === order.screeningId);
        if (!screening) {
          debugWarn('订单关联场次不存在:', {
            orderId: order.id,
            screeningId: order.screeningId,
          });
        }

        const movie = screening
          ? movies.find((item) => item.id === screening.movieId)
          : undefined;
        const cinema = screening
          ? cinemas.find((item) => item.id === screening.cinemaId)
          : undefined;

        let endTime: Date | undefined;
        if (screening && movie) {
          const startTime =
            screening.startTime instanceof Date
              ? screening.startTime
              : new Date(screening.startTime);
          endTime = new Date(startTime.getTime() + movie.duration * 60000);
        }

        const orderWithUser = order as OrderWithUser;
        const ticketToken = isTicketUsableStatus(order.status)
          ? createTicketToken(order.id)
          : null;

        return {
          ...order,
          endTime,
          screening: screening || null,
          movie: movie || null,
          cinema: cinema || null,
          ticketToken,
          user:
            orderWithUser.user ||
            (() => {
              const user = users.find((item) => item.id === order.userId);
              return user
                ? {
                    id: user.id,
                    username: user.username,
                  }
                : null;
            })(),
        };
      } catch (error) {
        console.error('处理订单详情时出错:', { orderId: order.id, error });
        return order;
      }
    });

    return NextResponse.json(ordersWithDetails);
  } catch (error) {
    console.error('获取订单列表失败:', error);
    return NextResponse.json(
      {
        error: '获取订单列表失败',
        orders: [],
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.response) {
      return authResult.response;
    }
    const currentUser = authResult.user;

    if (currentUser.role !== 'customer') {
      return NextResponse.json({ error: '仅普通用户可创建订单' }, { status: 403 });
    }

    const { screeningId, seats, totalPrice, paymentMethod } = await request.json();

    if (!screeningId || !seats || !totalPrice) {
      return NextResponse.json({ error: '缺少必填字段' }, { status: 400 });
    }

    if (
      !Array.isArray(seats) ||
      seats.length === 0 ||
      !seats.every((seat) => typeof seat?.id === 'string' && seat.id.trim())
    ) {
      return NextResponse.json({ error: '座位数据格式错误' }, { status: 400 });
    }

    const parsedTotalPrice = Number(totalPrice);
    if (!Number.isFinite(parsedTotalPrice) || parsedTotalPrice <= 0) {
      return NextResponse.json({ error: '订单金额无效' }, { status: 400 });
    }

    const result = await api.createPaidOrderAtomic({
      userId: currentUser.id,
      screeningId,
      seats,
      totalPrice: parsedTotalPrice,
      paymentMethod: paymentMethod || 'balance',
    });

    if (result.error) {
      return NextResponse.json(
        {
          error: result.error,
          conflictSeats: result.conflictSeats,
          currentBalance: result.currentBalance,
        },
        { status: result.code || 400 }
      );
    }

    return NextResponse.json({
      order: result.order,
      user: result.user ? sanitizeUser(result.user) : null,
    });
  } catch (error) {
    console.error('创建订单失败:', error);
    return NextResponse.json({ error: '创建订单失败' }, { status: 500 });
  }
}
