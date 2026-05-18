import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';
import { RecommendationFeedbackType } from '@/types';

const FEEDBACK_TYPES: RecommendationFeedbackType[] = ['not_interested', 'less_like_this'];

const isValidFeedbackType = (value: string): value is RecommendationFeedbackType =>
  FEEDBACK_TYPES.includes(value as RecommendationFeedbackType);

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.response) {
      return authResult.response;
    }
    const currentUser = authResult.user;

    const body = await request.json();
    const userId = currentUser.id;
    const movieId = typeof body.movieId === 'string' ? body.movieId.trim() : '';
    const type = typeof body.type === 'string' ? body.type.trim() : '';

    if (!movieId || !type) {
      return NextResponse.json({ error: '缺少 movieId 或 type' }, { status: 400 });
    }

    if (!isValidFeedbackType(type)) {
      return NextResponse.json({ error: '无效的反馈类型' }, { status: 400 });
    }

    const movie = await api.getMovieById(movieId);
    if (!movie) {
      return NextResponse.json({ error: '电影不存在' }, { status: 404 });
    }

    const feedback = await api.createOrUpdateRecommendationFeedback({
      userId,
      movieId,
      type,
    });

    return NextResponse.json({
      feedback,
      message: type === 'not_interested' ? '已标记为不感兴趣' : '已减少同类推荐',
    });
  } catch (error) {
    console.error('提交推荐反馈失败:', error);
    return NextResponse.json({ error: '提交推荐反馈失败' }, { status: 500 });
  }
}
