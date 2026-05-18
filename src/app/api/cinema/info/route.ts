import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { writeFile, unlink } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { getAuthenticatedUser } from '@/lib/serverAuth';

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]) => {
  if (isDev) {
    console.log(...args);
  }
};

export async function PUT(request: NextRequest) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    if (!['admin', 'cinema'].includes(currentUser.role)) {
      return NextResponse.json({ error: '无权修改影院信息' }, { status: 403 });
    }

    const formData = await request.formData();

    const requestCinemaId = (formData.get('cinemaId') as string) || '';
    const name = (formData.get('name') as string) || '';
    const address = (formData.get('address') as string) || '';
    const description = (formData.get('description') as string) || '';
    const totalScreens = parseInt((formData.get('totalScreens') as string) || '', 10);
    const posterFile = formData.get('poster') as File | null;

    let targetCinemaId = requestCinemaId;

    if (currentUser.role === 'cinema') {
      const ownCinema = await api.getCinemaByUserId(currentUser.id);
      if (!ownCinema) {
        return NextResponse.json({ error: '影院不存在' }, { status: 404 });
      }

      if (requestCinemaId && requestCinemaId !== ownCinema.id) {
        return NextResponse.json({ error: '无权修改其他影院信息' }, { status: 403 });
      }

      targetCinemaId = ownCinema.id;
    }

    if (!targetCinemaId || !name || !address) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const currentCinema = await api.getCinemaById(targetCinemaId);
    if (!currentCinema) {
      return NextResponse.json({ error: '影院不存在' }, { status: 404 });
    }

    let posterUrl = currentCinema.avatarUrl || '';

    if (posterFile) {
      if (posterUrl) {
        const oldFileName = posterUrl.startsWith('/') ? posterUrl.slice(1) : posterUrl;
        const oldFilePath = join(process.cwd(), 'public', oldFileName);

        if (
          existsSync(oldFilePath) &&
          !oldFileName.includes('origin.jpg') &&
          !oldFileName.includes('originpost.webp')
        ) {
          try {
            await unlink(oldFilePath);
            debugLog('已删除旧海报文件:', oldFileName);
          } catch (error) {
            console.error('删除旧海报文件失败:', error);
          }
        }
      }

      const posterBytes = await posterFile.arrayBuffer();
      const posterBuffer = Buffer.from(posterBytes);
      const cleanPosterName = posterFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const posterFileName = `cinema_poster_${currentCinema.userId}_${Date.now()}_${cleanPosterName}`;
      const posterPath = join(process.cwd(), 'public', posterFileName);
      await writeFile(posterPath, posterBuffer);
      posterUrl = `/${posterFileName}`;
    }

    const savedCinema = await api.updateCinema(targetCinemaId, {
      name,
      address,
      description,
      totalScreens: Number.isFinite(totalScreens) && totalScreens > 0 ? totalScreens : 1,
      avatarUrl: posterUrl,
    });

    if (!savedCinema) {
      return NextResponse.json({ error: '影院不存在' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: '影院信息更新成功',
      cinema: savedCinema,
    });
  } catch (error) {
    console.error('更新影院信息失败:', error);
    return NextResponse.json({ error: '更新影院信息失败' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const cinemaId = searchParams.get('cinemaId');
    const userId = searchParams.get('userId');

    if (currentUser.role === 'admin') {
      if (cinemaId) {
        const cinema = await api.getCinemaById(cinemaId);
        if (!cinema) {
          return NextResponse.json({ error: '影院不存在' }, { status: 404 });
        }

        return NextResponse.json({ success: true, cinema });
      }

      if (userId) {
        const cinema = await api.getCinemaByUserId(userId);
        if (!cinema) {
          return NextResponse.json({ error: '影院不存在' }, { status: 404 });
        }

        return NextResponse.json({ success: true, cinema });
      }

      return NextResponse.json({ error: '缺少影院ID或用户ID' }, { status: 400 });
    }

    if (currentUser.role !== 'cinema') {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    const cinema = await api.getCinemaByUserId(currentUser.id);
    if (!cinema) {
      return NextResponse.json({ error: '影院不存在' }, { status: 404 });
    }

    return NextResponse.json({ success: true, cinema });
  } catch (error) {
    console.error('获取影院信息失败:', error);
    return NextResponse.json({ error: '获取影院信息失败' }, { status: 500 });
  }
}
