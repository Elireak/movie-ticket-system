import { NextRequest, NextResponse } from 'next/server';
import { createWriteStream, existsSync } from 'fs';
import { mkdir, unlink } from 'fs/promises';
import { basename, extname, join, normalize, sep } from 'path';
import { requireAuth } from '@/lib/serverAuth';
import type { AuthRole } from '@/lib/serverAuth';

export const maxDuration = 300;
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

type UploadType =
  | 'poster'
  | 'trailer'
  | 'actor'
  | 'cinema'
  | 'avatar'
  | 'idCardFront'
  | 'idCardBack'
  | 'businessLicense'
  | 'idcard'
  | 'license';

const VALID_UPLOAD_TYPES = new Set<UploadType>([
  'poster',
  'trailer',
  'actor',
  'cinema',
  'avatar',
  'idCardFront',
  'idCardBack',
  'businessLicense',
  'idcard',
  'license',
]);

const IMAGE_UPLOAD_TYPES = new Set<UploadType>([
  'poster',
  'actor',
  'cinema',
  'avatar',
  'idCardFront',
  'idCardBack',
  'businessLicense',
  'idcard',
  'license',
]);

const VIDEO_UPLOAD_TYPES = new Set<UploadType>(['trailer']);

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.avi', '.mov', '.webm', '.ogg']);

const MAX_SIZE_BYTES_BY_TYPE: Record<UploadType, number> = {
  poster: 5 * 1024 * 1024,
  trailer: 200 * 1024 * 1024,
  actor: 2 * 1024 * 1024,
  cinema: 5 * 1024 * 1024,
  avatar: 3 * 1024 * 1024,
  idCardFront: 5 * 1024 * 1024,
  idCardBack: 5 * 1024 * 1024,
  businessLicense: 5 * 1024 * 1024,
  idcard: 5 * 1024 * 1024,
  license: 5 * 1024 * 1024,
};

const UPLOAD_PERMISSIONS: Record<AuthRole, Set<UploadType>> = {
  admin: new Set(VALID_UPLOAD_TYPES),
  cinema: new Set([
    'cinema',
    'avatar',
    'idCardFront',
    'idCardBack',
    'businessLicense',
    'idcard',
    'license',
  ]),
  customer: new Set(['avatar']),
};

const DEFAULT_FILE_NAMES = new Set(['origin.jpg', 'poster_1_1766653241303_originpost.webp']);

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]) => {
  if (isDev) {
    console.log(...args);
  }
};

const sanitizeToken = (value: string, fallback = 'unknown'): string => {
  const sanitized = value
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 60);

  return sanitized || fallback;
};

const isPathInside = (pathToCheck: string, parentDir: string): boolean => {
  const normalizedPath = normalize(pathToCheck);
  const normalizedParent = normalize(parentDir);
  return (
    normalizedPath === normalizedParent ||
    normalizedPath.startsWith(`${normalizedParent}${sep}`)
  );
};

const resolveRelativePathFromUrl = (fileUrl: string): string | null => {
  const trimmed = fileUrl.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return null;
  }

  const pathWithoutQuery = trimmed.split('?')[0];
  let relativePath = pathWithoutQuery;

  if (relativePath.startsWith('/api/static/')) {
    relativePath = relativePath.slice('/api/static/'.length);
  } else if (relativePath.startsWith('/api/uploads/')) {
    relativePath = relativePath.slice('/api/uploads/'.length);
  } else if (relativePath.startsWith('/')) {
    relativePath = relativePath.slice(1);
  }

  if (!relativePath || relativePath.includes('..') || relativePath.includes('\\')) {
    return null;
  }

  return normalize(relativePath).replace(/\\/g, '/');
};

const resolveManagedFileAbsolutePath = (fileUrl: string): string | null => {
  const relativePath = resolveRelativePathFromUrl(fileUrl);
  if (!relativePath) {
    return null;
  }

  if (!relativePath.startsWith('uploads/') && !relativePath.startsWith('trailers/')) {
    return null;
  }

  const publicDir = normalize(join(process.cwd(), 'public'));
  const uploadsDir = normalize(join(publicDir, 'uploads'));
  const trailersDir = normalize(join(publicDir, 'trailers'));
  const candidate = normalize(join(publicDir, relativePath));

  if (!isPathInside(candidate, uploadsDir) && !isPathInside(candidate, trailersDir)) {
    return null;
  }

  return candidate;
};

const isValidExtensionForType = (type: UploadType, extension: string): boolean => {
  if (VIDEO_UPLOAD_TYPES.has(type)) {
    return VIDEO_EXTENSIONS.has(extension);
  }

  if (IMAGE_UPLOAD_TYPES.has(type)) {
    return IMAGE_EXTENSIONS.has(extension);
  }

  return false;
};

const buildFileName = (type: UploadType, entityId: string, extension: string): string => {
  const safeType = sanitizeToken(type);
  const safeEntityId = sanitizeToken(entityId, 'anonymous');
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${safeType}_${safeEntityId}_${Date.now()}_${randomSuffix}${extension}`;
};

async function deleteOldFileIfNeeded(oldFileUrl: string | null, newFilePath: string): Promise<void> {
  if (!oldFileUrl) {
    return;
  }

  const oldFilePath = resolveManagedFileAbsolutePath(oldFileUrl);
  if (!oldFilePath) {
    return;
  }

  if (DEFAULT_FILE_NAMES.has(basename(oldFilePath))) {
    return;
  }

  if (normalize(oldFilePath) === normalize(newFilePath)) {
    return;
  }

  if (!existsSync(oldFilePath)) {
    return;
  }

  try {
    await unlink(oldFilePath);
    debugLog('已删除旧文件:', oldFilePath);
  } catch (error) {
    console.error('删除旧文件失败:', error);
  }
}

export async function POST(request: NextRequest) {
  debugLog('=== 简单上传 API 调用开始 ===');

  try {
    const authResult = await requireAuth(request);
    if (authResult.response) {
      return authResult.response;
    }
    const currentUser = authResult.user;

    const url = new URL(request.url);
    const rawType = (url.searchParams.get('type') || '').trim();
    const entityId = url.searchParams.get('entityId') || currentUser.id;
    const rawFileName = url.searchParams.get('fileName') || '';
    const oldFileUrl = url.searchParams.get('oldFileUrl');

    if (!VALID_UPLOAD_TYPES.has(rawType as UploadType)) {
      return NextResponse.json({ error: '不支持的上传类型' }, { status: 400 });
    }
    const type = rawType as UploadType;

    if (!UPLOAD_PERMISSIONS[currentUser.role].has(type)) {
      return NextResponse.json({ error: '无权上传该类型文件' }, { status: 403 });
    }

    const extension = extname(rawFileName || '').toLowerCase();
    if (!extension || extension.length > 12 || !isValidExtensionForType(type, extension)) {
      return NextResponse.json({ error: '文件扩展名不合法或与上传类型不匹配' }, { status: 400 });
    }

    const maxSize = MAX_SIZE_BYTES_BY_TYPE[type];
    const contentLength = Number(request.headers.get('content-length') || 0);
    if (Number.isFinite(contentLength) && contentLength > maxSize) {
      return NextResponse.json(
        { error: `文件大小超过限制，最大 ${(maxSize / 1024 / 1024).toFixed(0)}MB` },
        { status: 413 }
      );
    }

    const fileBuffer = Buffer.from(await request.arrayBuffer());
    if (fileBuffer.length === 0) {
      return NextResponse.json({ error: '请求体为空' }, { status: 400 });
    }
    if (fileBuffer.length > maxSize) {
      return NextResponse.json(
        { error: `文件大小超过限制，最大 ${(maxSize / 1024 / 1024).toFixed(0)}MB` },
        { status: 413 }
      );
    }

    const generatedFileName = buildFileName(type, entityId, extension);
    const uploadDir = VIDEO_UPLOAD_TYPES.has(type)
      ? join(process.cwd(), 'public', 'trailers')
      : join(process.cwd(), 'public', 'uploads');
    const filePath = join(uploadDir, generatedFileName);
    const fileUrl = VIDEO_UPLOAD_TYPES.has(type)
      ? `/trailers/${generatedFileName}`
      : `/uploads/${generatedFileName}`;

    if (!existsSync(uploadDir)) {
      await mkdir(uploadDir, { recursive: true });
    }

    const startTime = Date.now();
    await new Promise<void>((resolve, reject) => {
      const writeStream = createWriteStream(filePath);
      writeStream.write(fileBuffer);
      writeStream.end();
      writeStream.on('finish', resolve);
      writeStream.on('error', reject);
    });

    await deleteOldFileIfNeeded(oldFileUrl, filePath);

    const uploadTime = Date.now() - startTime;
    const uploadSpeed = (fileBuffer.length / 1024 / 1024) / Math.max(uploadTime / 1000, 0.001);

    debugLog('文件上传成功:', {
      userId: currentUser.id,
      role: currentUser.role,
      type,
      fileUrl,
      fileSizeMB: (fileBuffer.length / 1024 / 1024).toFixed(2),
      uploadTimeMs: uploadTime,
    });

    return NextResponse.json({
      success: true,
      fileUrl,
      fileName: generatedFileName,
      fileSize: fileBuffer.length,
      uploadTime,
      uploadSpeed,
      message: '文件上传成功',
    });
  } catch (error) {
    console.error('上传处理失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '上传失败' },
      { status: 500 }
    );
  }
}

