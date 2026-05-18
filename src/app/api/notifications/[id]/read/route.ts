import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';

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

    const { id: notificationId } = await params;
    const payload = (await request.json().catch(() => ({}))) as { read?: boolean };

    if (typeof payload.read !== 'boolean') {
      return NextResponse.json({ error: '缺少 read 参数' }, { status: 400 });
    }

    const allNotifications = await api.getNotifications();
    const target = allNotifications.find((item) => item.id === notificationId);
    if (!target) {
      return NextResponse.json({ error: '通知不存在' }, { status: 404 });
    }

    if (currentUser.role !== 'admin' && target.userId !== currentUser.id) {
      return NextResponse.json({ error: '无权修改该通知状态' }, { status: 403 });
    }

    const updated = await api.updateNotificationReadStatus(notificationId, payload.read);
    if (!updated) {
      return NextResponse.json({ error: '通知不存在' }, { status: 404 });
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error('更新通知状态失败:', error);
    return NextResponse.json({ error: '更新通知状态失败' }, { status: 500 });
  }
}
