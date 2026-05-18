import { NextRequest, NextResponse } from 'next/server';
import { sanitizeUser } from '@/lib/auth';
import { api } from '@/lib/data';
import { requireRole } from '@/lib/serverAuth';

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireRole(request, ['admin']);
    if (authResult.response) {
      return authResult.response;
    }

    const users = await api.getUsers();
    return NextResponse.json(users.map((user) => sanitizeUser(user)));
  } catch {
    return NextResponse.json(
      {
        error: '获取用户列表失败',
        users: [],
      },
      { status: 500 }
    );
  }
}
