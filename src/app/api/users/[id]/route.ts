import { NextRequest, NextResponse } from 'next/server';
import { sanitizeUser } from '@/lib/auth';
import { api } from '@/lib/data';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { User } from '@/types';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: '用户ID是必填项' }, { status: 400 });
    }

    if (currentUser.role !== 'admin' && currentUser.id !== id) {
      return NextResponse.json({ error: '无权访问其他用户信息' }, { status: 403 });
    }

    const user = await api.getUserById(id);
    if (!user) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    return NextResponse.json(sanitizeUser(user));
  } catch (error) {
    console.error('获取用户信息失败:', error);
    return NextResponse.json({ error: '获取用户信息失败' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { id } = await params;
    const updateData = (await request.json()) as Partial<User>;

    if (!id) {
      return NextResponse.json({ error: '用户ID是必填项' }, { status: 400 });
    }

    if (currentUser.role !== 'admin' && currentUser.id !== id) {
      return NextResponse.json({ error: '无权更新其他用户信息' }, { status: 403 });
    }

    const existingUser = await api.getUserById(id);
    if (!existingUser) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    const updatedUser = await api.updateUser(id, updateData);
    if (!updatedUser) {
      return NextResponse.json({ error: '更新用户失败' }, { status: 500 });
    }

    return NextResponse.json(sanitizeUser(updatedUser));
  } catch (error) {
    console.error('更新用户信息失败:', error);
    return NextResponse.json({ error: '更新用户信息失败' }, { status: 500 });
  }
}
