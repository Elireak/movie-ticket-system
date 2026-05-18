import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';

const toSafeContent = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const reviewId = searchParams.get('reviewId') || undefined;
    const movieId = searchParams.get('movieId') || undefined;

    const [rawReplies, users, reviews] = await Promise.all([
      api.getReviewReplies(reviewId),
      api.getUsers(),
      api.getReviews(movieId),
    ]);

    const reviewIdSet = new Set(reviews.map((review) => review.id));
    const filteredReplies = movieId
      ? rawReplies.filter((reply) => reviewIdSet.has(reply.reviewId))
      : rawReplies;

    const repliesWithUser = filteredReplies
      .map((reply) => {
        const author = users.find((user) => user.id === reply.userId);
        const replyToUser = reply.replyToUserId
          ? users.find((user) => user.id === reply.replyToUserId)
          : null;

        return {
          ...reply,
          user: author
            ? {
                id: author.id,
                username: author.username,
                avatarUrl: author.avatarUrl,
              }
            : null,
          replyToUser: replyToUser
            ? {
                id: replyToUser.id,
                username: replyToUser.username,
                avatarUrl: replyToUser.avatarUrl,
              }
            : null,
        };
      })
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );

    return NextResponse.json({ replies: repliesWithUser });
  } catch (error) {
    console.error('获取回复列表失败:', error);
    return NextResponse.json({ error: '获取回复列表失败', replies: [] }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.response) {
      return authResult.response;
    }
    const currentUser = authResult.user;

    const body = await request.json();
    const reviewId = typeof body.reviewId === 'string' ? body.reviewId : '';
    const userId = currentUser.id;
    const replyToUserId = typeof body.replyToUserId === 'string' ? body.replyToUserId : undefined;
    const replyToReplyId = typeof body.replyToReplyId === 'string' ? body.replyToReplyId : undefined;
    const content = toSafeContent(body.content);

    if (!reviewId || !userId) {
      return NextResponse.json({ error: '缺少 reviewId 或 userId' }, { status: 400 });
    }

    if (content.length < 1 || content.length > 500) {
      return NextResponse.json({ error: '回复内容长度需在 1 到 500 个字符之间' }, { status: 400 });
    }

    const [review, replyToReply] = await Promise.all([
      api.getReviewById(reviewId),
      replyToReplyId ? api.getReviewReplyById(replyToReplyId) : Promise.resolve(null),
    ]);

    if (!review) {
      return NextResponse.json({ error: '评论不存在' }, { status: 404 });
    }

    if (replyToReplyId) {
      if (!replyToReply) {
        return NextResponse.json({ error: '被回复的楼层不存在' }, { status: 404 });
      }
      if (replyToReply.reviewId !== reviewId) {
        return NextResponse.json({ error: '回复楼层与评论不匹配' }, { status: 400 });
      }
    }

    const created = await api.createReviewReply({
      reviewId,
      userId,
      content,
      replyToUserId,
      replyToReplyId,
    });

    const replyToUser = replyToUserId ? await api.getUserById(replyToUserId) : null;

    return NextResponse.json(
      {
        reply: {
          ...created,
          user: {
            id: currentUser.id,
            username: currentUser.username,
            avatarUrl: currentUser.avatarUrl,
          },
          replyToUser: replyToUser
            ? {
                id: replyToUser.id,
                username: replyToUser.username,
                avatarUrl: replyToUser.avatarUrl,
              }
            : null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('创建回复失败:', error);
    return NextResponse.json({ error: '创建回复失败' }, { status: 500 });
  }
}
