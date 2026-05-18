import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireRole } from '@/lib/serverAuth';

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireRole(request, ['admin']);
    if (authResult.response) {
      return authResult.response;
    }

    const [users, movies, orders, cinemas] = await Promise.all([
      api.getUsers(),
      api.getMovies(),
      api.getOrders(),
      api.getCinemas(),
    ]);

    const totalUsers = users.length;
    const totalMovies = movies.length;
    const totalOrders = orders.length;
    const totalCinemas = cinemas.length;
    const pendingCinemas = cinemas.filter(
      (cinema) => cinema.verificationStatus === 'pending'
    ).length;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayOrders = orders.filter((order) => {
      const orderDate = new Date(order.createdAt);
      return orderDate >= today && orderDate < tomorrow;
    }).length;

    const todayRevenue = orders
      .filter((order) => {
        const orderDate = new Date(order.createdAt);
        return (
          orderDate >= today &&
          orderDate < tomorrow &&
          ['paid', 'ticket_collected'].includes(order.status)
        );
      })
      .reduce((sum, order) => sum + order.totalPrice, 0);

    const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthlyRevenue = orders
      .filter((order) => {
        const orderDate = new Date(order.createdAt);
        return (
          orderDate >= firstDayOfMonth &&
          ['paid', 'ticket_collected'].includes(order.status)
        );
      })
      .reduce((sum, order) => sum + order.totalPrice, 0);

    return NextResponse.json({
      totalUsers,
      totalMovies,
      totalOrders,
      totalCinemas,
      pendingCinemas,
      todayOrders,
      todayRevenue,
      monthlyRevenue,
    });
  } catch (error) {
    console.error('获取统计数据失败:', error);
    return NextResponse.json({ error: '获取统计数据失败' }, { status: 500 });
  }
}
