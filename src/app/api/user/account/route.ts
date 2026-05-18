import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie, sanitizeUser } from '@/lib/auth';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';

const getActiveAdminCount = async (): Promise<number> => {
  const users = await api.getUsers();
  return users.filter(
    (user) => user.role === 'admin' && user.status !== 'deactivated'
  ).length;
};

export async function DELETE(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.response) {
      return authResult.response;
    }

    const currentUser = authResult.user;
    if (currentUser.role === 'admin') {
      const activeAdminCount = await getActiveAdminCount();
      if (activeAdminCount <= 1) {
        return NextResponse.json(
          { error: '当前账号是最后一个管理员，不能注销' },
          { status: 409 }
        );
      }
    }

    const deactivatedUser = await api.deactivateUser(currentUser.id);
    if (!deactivatedUser) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    const response = NextResponse.json({
      success: true,
      message: '账户已注销',
      user: sanitizeUser(deactivatedUser),
    });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    console.error('注销账户失败:', error);
    return NextResponse.json({ error: '注销账户失败' }, { status: 500 });
  }
}
