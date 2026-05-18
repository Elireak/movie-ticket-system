import { NextRequest, NextResponse } from 'next/server';
import { sanitizeUser } from '@/lib/auth';
import { api } from '@/lib/data';
import { requireAuth } from '@/lib/serverAuth';
import { writeFile, unlink } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]) => {
  if (isDev) {
    console.log(...args);
  }
};

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.response) {
      return authResult.response;
    }
    const currentUser = authResult.user;

    const formData = await request.formData();
    const avatarFile = formData.get('avatar') as File;

    if (!avatarFile) {
      return NextResponse.json({ error: '请选择头像文件' }, { status: 400 });
    }

    if (avatarFile.size === 0) {
      return NextResponse.json({ error: '文件为空，请重新选择' }, { status: 400 });
    }

    const oldAvatarUrl = currentUser.avatarUrl;

    const avatarBytes = await avatarFile.arrayBuffer();
    const avatarBuffer = Buffer.from(avatarBytes);

    const cleanFileName = avatarFile.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const avatarFileName = `avatar_${currentUser.id}_${Date.now()}_${cleanFileName}`;
    const avatarPath = join(process.cwd(), 'public', avatarFileName);

    await writeFile(avatarPath, avatarBuffer);
    const avatarUrl = `/${avatarFileName}`;

    const user = await api.updateUserProfile(currentUser.id, { avatarUrl });
    if (!user) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    if (oldAvatarUrl && oldAvatarUrl !== avatarUrl) {
      try {
        const oldFileName = oldAvatarUrl.startsWith('/') ? oldAvatarUrl.slice(1) : oldAvatarUrl;

        if (oldFileName.includes('origin.jpg')) {
          debugLog('旧头像是默认图片，跳过删除:', oldFileName);
        } else {
          const oldAvatarPath = join(process.cwd(), 'public', oldFileName);
          if (existsSync(oldAvatarPath)) {
            await unlink(oldAvatarPath);
            debugLog('已删除旧头像文件:', oldAvatarPath);
          }
        }
      } catch (error) {
        console.error('删除旧头像失败:', error);
      }
    }

    const cinema = await api.getCinemaByUserId(currentUser.id);
    if (cinema) {
      await api.updateCinema(cinema.id, { avatarUrl });
    }

    return NextResponse.json({
      success: true,
      message: '头像上传成功',
      avatarUrl,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error('头像上传失败:', error);
    return NextResponse.json(
      { error: `头像上传失败: ${error instanceof Error ? error.message : '未知错误'}` },
      { status: 500 }
    );
  }
}
