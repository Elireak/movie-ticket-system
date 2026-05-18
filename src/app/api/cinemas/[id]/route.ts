import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    // 从数据库获取影院信息
    const cinema = await api.getCinemaById(id);
    
    if (!cinema) {
      return NextResponse.json({ error: '影院不存在' }, { status: 404 });
    }

    return NextResponse.json(cinema);
  } catch (error) {
    console.error('获取影院详情失败:', error);
    return NextResponse.json({ error: '获取影院详情失败' }, { status: 500 });
  }
}