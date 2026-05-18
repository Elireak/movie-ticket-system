import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: '用户ID是必填项' }, { status: 400 });
    }

    const [user, allReviews, allReplies] = await Promise.all([
      api.getUserById(id),
      api.getReviews(),
      api.getReviewReplies(),
    ]);

    if (!user) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    const reviewCount = allReviews.filter((review) => review.userId === user.id).length;
    const replyCount = allReplies.filter((reply) => reply.userId === user.id).length;

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      stats: {
        reviewCount,
        replyCount,
      },
    });
  } catch (error) {
    console.error('获取公开用户信息失败:', error);
    return NextResponse.json({ error: '获取公开用户信息失败' }, { status: 500 });
  }
}
