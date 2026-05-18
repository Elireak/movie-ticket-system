import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';

export async function DELETE(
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
    if (!id) {
      return NextResponse.json({ error: '缺少回复ID' }, { status: 400 });
    }

    const reply = await api.getReviewReplyById(id);
    if (!reply) {
      return NextResponse.json({ error: '回复不存在' }, { status: 404 });
    }

    const canDelete = currentUser.role === 'admin' || reply.userId === currentUser.id;
    if (!canDelete) {
      return NextResponse.json({ error: '无权限删除该回复' }, { status: 403 });
    }

    const deleted = await api.deleteReviewReply(id);
    if (!deleted) {
      return NextResponse.json({ error: '回复不存在' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: '回复删除成功' });
  } catch (error) {
    console.error('删除回复失败:', error);
    return NextResponse.json({ error: '删除回复失败' }, { status: 500 });
  }
}
