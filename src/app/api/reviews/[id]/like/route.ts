import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';

export async function POST(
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

    const result = await api.toggleReviewLike(id, currentUser.id);
    if (!result.review) {
      return NextResponse.json({ error: '评论不存在' }, { status: 404 });
    }

    const author = await api.getUserById(result.review.userId);

    return NextResponse.json({
      liked: result.liked,
      review: {
        ...result.review,
        user: author
          ? {
              id: author.id,
              username: author.username,
              avatarUrl: author.avatarUrl,
            }
          : null,
        likedByViewer: result.review.likedUserIds.includes(currentUser.id),
      },
    });
  } catch (error) {
    console.error('点赞评论失败:', error);
    return NextResponse.json({ error: '点赞评论失败' }, { status: 500 });
  }
}
