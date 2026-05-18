import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import {
  attachSessionCookie,
  clearSessionCookie,
  getSessionFromRequest,
  sanitizeUser,
} from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const user = await api.getUserById(session.userId);
    if (!user || user.status === 'deactivated') {
      const response = NextResponse.json({ error: '未登录' }, { status: 401 });
      clearSessionCookie(response);
      return response;
    }

    const response = NextResponse.json(sanitizeUser(user));
    if (user.role !== session.role) {
      attachSessionCookie(response, { userId: user.id, role: user.role });
    }

    return response;
  } catch {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
