import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { Notification } from '@/types';
import { requireAuth, requireRole } from '@/lib/serverAuth';

const VALID_NOTIFICATION_TYPES: Notification['type'][] = [
  'screening_cancelled',
  'refund_processed',
  'order_confirmed',
  'ticket_reminder',
];

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.response) {
      return authResult.response;
    }
    const currentUser = authResult.user;

    const { searchParams } = new URL(request.url);
    const requestedUserId = searchParams.get('userId');

    const targetUserId =
      currentUser.role === 'admin' ? requestedUserId || undefined : currentUser.id;

    const userNotifications = await api.getNotifications(targetUserId);
    userNotifications.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return NextResponse.json(userNotifications);
  } catch (error) {
    console.error('获取通知失败:', error);
    return NextResponse.json({ error: '获取通知失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireRole(request, ['admin']);
    if (authResult.response) {
      return authResult.response;
    }

    const payload = (await request.json()) as Partial<Notification>;

    if (
      !payload.userId ||
      !payload.title ||
      !payload.message ||
      !payload.type ||
      !VALID_NOTIFICATION_TYPES.includes(payload.type)
    ) {
      return NextResponse.json({ error: '通知参数错误' }, { status: 400 });
    }

    const newNotification = await api.createNotification({
      userId: payload.userId,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      relatedOrderId: payload.relatedOrderId,
      relatedScreeningId: payload.relatedScreeningId,
      isRead: false,
    });

    return NextResponse.json(newNotification, { status: 201 });
  } catch (error) {
    console.error('创建通知失败:', error);
    return NextResponse.json({ error: '创建通知失败' }, { status: 500 });
  }
}
