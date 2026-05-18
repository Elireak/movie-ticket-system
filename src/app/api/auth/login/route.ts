import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { attachSessionCookie, sanitizeUser } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { account, username, password } = await request.json();
    const loginAccount = String(account || username || '').trim();

    if (!loginAccount || !password) {
      return NextResponse.json(
        { error: '账号和密码不能为空' },
        { status: 400 }
      );
    }

    const user = await api.login(loginAccount, password);

    if (!user) {
      return NextResponse.json(
        { error: '账号/邮箱或密码错误' },
        { status: 401 }
      );
    }

    const response = NextResponse.json(sanitizeUser(user));
    attachSessionCookie(response, { userId: user.id, role: user.role });
    return response;
  } catch {
    return NextResponse.json(
      { error: '服务器错误' },
      { status: 500 }
    );
  }
}
