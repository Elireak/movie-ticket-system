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
      return NextResponse.json({ error: '缺少评论ID' }, { status: 400 });
    }

    const review = await api.getReviewById(id);
    if (!review) {
      return NextResponse.json({ error: '评论不存在' }, { status: 404 });
    }

    const canDelete = currentUser.role === 'admin' || review.userId === currentUser.id;
    if (!canDelete) {
      return NextResponse.json({ error: '无权限删除该评论' }, { status: 403 });
    }

    const deleted = await api.deleteReview(id);
    if (!deleted) {
      return NextResponse.json({ error: '评论不存在' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: '评论删除成功' });
  } catch (error) {
    console.error('删除评论失败:', error);
    return NextResponse.json({ error: '删除评论失败' }, { status: 500 });
  }
}
