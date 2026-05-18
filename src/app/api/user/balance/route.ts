import { NextRequest, NextResponse } from 'next/server';
import { sanitizeUser } from '@/lib/auth';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.response) {
      return authResult.response;
    }
    const currentUser = authResult.user;

    const { amount } = (await request.json()) as {
      amount?: number;
    };

    if (!amount || amount <= 0) {
      return NextResponse.json({ error: '参数无效' }, { status: 400 });
    }

    const updatedUser = await api.updateUserBalance(currentUser.id, amount);
    if (!updatedUser) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      newBalance: updatedUser.balance,
      message: '充值成功',
      user: sanitizeUser(updatedUser),
    });
  } catch {
    return NextResponse.json({ error: '充值失败' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.response) {
      return authResult.response;
    }
    const currentUser = authResult.user;

    const { username, email, phone } = (await request.json()) as {
      username?: string;
      email?: string;
      phone?: string;
    };

    const normalizedUsername =
      typeof username === 'string' ? username.trim() : undefined;
    const normalizedEmail = typeof email === 'string' ? email.trim() : undefined;
    const normalizedPhone = typeof phone === 'string' ? phone.trim() : undefined;

    if (normalizedUsername !== undefined && normalizedUsername.length < 2) {
      return NextResponse.json({ error: '用户名至少 2 个字符' }, { status: 400 });
    }

    if (normalizedUsername) {
      const allUsers = await api.getUsers();
      const duplicated = allUsers.find(
        (user) =>
          user.id !== currentUser.id &&
          (user.username || '').trim().toLocaleLowerCase('zh-CN') ===
            normalizedUsername.toLocaleLowerCase('zh-CN')
      );
      if (duplicated) {
        return NextResponse.json({ error: '用户名已存在' }, { status: 409 });
      }
    }

    const updatedUser = await api.updateUserProfile(currentUser.id, {
      username: normalizedUsername,
      email: normalizedEmail,
      phone: normalizedPhone,
    });

    if (!updatedUser) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    return NextResponse.json(sanitizeUser(updatedUser));
  } catch {
    return NextResponse.json({ error: '更新用户信息失败' }, { status: 500 });
  }
}
