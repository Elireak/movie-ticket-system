import { NextRequest, NextResponse } from 'next/server';
import { sanitizeUser } from '@/lib/auth';
import { api } from '@/lib/data';
import { requireRole } from '@/lib/serverAuth';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireRole(request, ['admin']);
    if (authResult.response) {
      return authResult.response;
    }

    const { id } = await params;
    const { role } = (await request.json()) as {
      role?: 'admin' | 'cinema' | 'customer';
    };

    if (!role || !['admin', 'cinema', 'customer'].includes(role)) {
      return NextResponse.json({ error: '无效的角色' }, { status: 400 });
    }

    const user = await api.getUserById(id);
    if (!user) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    const updatedUser = await api.updateUserRole(id, role);
    if (!updatedUser) {
      return NextResponse.json({ error: '更新用户角色失败' }, { status: 500 });
    }

    return NextResponse.json({
      message: '用户角色更新成功',
      user: sanitizeUser(updatedUser),
    });
  } catch (error) {
    console.error('更新用户角色失败:', error);
    return NextResponse.json({ error: '更新用户角色失败' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireRole(request, ['admin']);
    if (authResult.response) {
      return authResult.response;
    }

    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: '缺少用户ID' }, { status: 400 });
    }

    if (id === authResult.user.id) {
      return NextResponse.json(
        { error: '请在个人中心注销当前登录账号' },
        { status: 400 }
      );
    }

    const user = await api.getUserById(id);
    if (!user) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    if (user.status === 'deactivated') {
      return NextResponse.json({
        success: true,
        message: '账户已注销',
        user: sanitizeUser(user),
      });
    }

    if (user.role === 'admin') {
      const allUsers = await api.getUsers();
      const activeAdminCount = allUsers.filter(
        (item) => item.role === 'admin' && item.status !== 'deactivated'
      ).length;
      if (activeAdminCount <= 1) {
        return NextResponse.json(
          { error: '不能注销最后一个管理员账号' },
          { status: 409 }
        );
      }
    }

    const deactivatedUser = await api.deactivateUser(id);
    if (!deactivatedUser) {
      return NextResponse.json({ error: '注销账户失败' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: '账户已注销',
      user: sanitizeUser(deactivatedUser),
    });
  } catch (error) {
    console.error('注销用户失败:', error);
    return NextResponse.json({ error: '注销用户失败' }, { status: 500 });
  }
}
