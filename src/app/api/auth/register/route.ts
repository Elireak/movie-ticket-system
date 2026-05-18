import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { attachSessionCookie, sanitizeUser } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { account, username, email, phone, password, role } = await request.json();
    const accountValue = String(account || '').trim();
    const usernameValue = String(username || '').trim();

    if (!accountValue || !email || !phone || !password || !role) {
      return NextResponse.json(
        { error: '账号、邮箱、电话、密码和类型均为必填项' },
        { status: 400 }
      );
    }

    if (role !== 'customer' && role !== 'cinema') {
      return NextResponse.json(
        { error: '仅支持注册用户或影院账号' },
        { status: 400 }
      );
    }

    const newUser = await api.register({
      account: accountValue,
      username: usernameValue || accountValue,
      email,
      password,
      role,
      phone,
      balance: 0,
    });
    const response = NextResponse.json(sanitizeUser(newUser));
    attachSessionCookie(response, { userId: newUser.id, role: newUser.role });
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : '注册失败';
    const status =
      /已存在|已被注册/.test(message) ? 409 : /不能为空/.test(message) ? 400 : 500;
    return NextResponse.json(
      { error: message || '注册失败' },
      { status }
    );
  }
}
