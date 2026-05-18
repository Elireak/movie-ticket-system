import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireRole } from '@/lib/serverAuth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const actor = await api.getActorById(id);
    if (!actor) {
      return NextResponse.json({ error: '演员不存在' }, { status: 404 });
    }
    return NextResponse.json(actor);
  } catch (error) {
    console.error('获取演员详情失败:', error);
    return NextResponse.json({ error: '获取演员详情失败' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireRole(request, ['admin'], {
      forbiddenMessage: '仅管理员可更新演员',
    });
    if (authResult.response) {
      return authResult.response;
    }

    const { id } = await params;
    const payload = (await request.json()) as {
      name?: string;
      avatarUrl?: string;
      bio?: string;
    };

    const updated = await api.updateActor(id, {
      name: payload.name,
      avatarUrl: payload.avatarUrl,
      bio: payload.bio,
    });

    if (!updated) {
      return NextResponse.json({ error: '演员不存在' }, { status: 404 });
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error('更新演员失败:', error);
    const message = error instanceof Error ? error.message : '更新演员失败';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireRole(request, ['admin'], {
      forbiddenMessage: '仅管理员可删除演员',
    });
    if (authResult.response) {
      return authResult.response;
    }

    const { id } = await params;
    const deleted = await api.deleteActor(id);
    if (!deleted) {
      return NextResponse.json({ error: '演员不存在' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除演员失败:', error);
    return NextResponse.json({ error: '删除演员失败' }, { status: 500 });
  }
}
