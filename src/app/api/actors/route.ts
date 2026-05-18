import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { requireRole } from '@/lib/serverAuth';

export async function GET() {
  try {
    const actors = await api.getActors();
    const sorted = [...actors].sort((a, b) =>
      a.name.localeCompare(b.name, 'zh-CN', { sensitivity: 'base' })
    );
    return NextResponse.json(sorted);
  } catch (error) {
    console.error('获取演员列表失败:', error);
    return NextResponse.json({ error: '获取演员列表失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireRole(request, ['admin'], {
      forbiddenMessage: '仅管理员可创建演员',
    });
    if (authResult.response) {
      return authResult.response;
    }

    const payload = (await request.json()) as {
      id?: string;
      name?: string;
      avatarUrl?: string;
      bio?: string;
    };

    if (!payload.name || !payload.name.trim()) {
      return NextResponse.json({ error: '演员姓名不能为空' }, { status: 400 });
    }

    const actor = await api.addActor({
      id: payload.id?.trim() || undefined,
      name: payload.name.trim(),
      avatarUrl: payload.avatarUrl?.trim() || undefined,
      bio: payload.bio?.trim() || undefined,
    });
    return NextResponse.json(actor);
  } catch (error) {
    console.error('创建演员失败:', error);
    const message = error instanceof Error ? error.message : '创建演员失败';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
