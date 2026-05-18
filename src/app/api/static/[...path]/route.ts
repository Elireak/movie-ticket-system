import { NextRequest, NextResponse } from 'next/server';
import { readFile, stat } from 'fs/promises';
import { join, normalize, sep } from 'path';

const isPathInside = (pathToCheck: string, parentDir: string): boolean => {
  const normalizedPath = normalize(pathToCheck);
  const normalizedParent = normalize(parentDir);
  return (
    normalizedPath === normalizedParent ||
    normalizedPath.startsWith(`${normalizedParent}${sep}`)
  );
};

const isSafeRelativePath = (value: string): boolean => {
  if (!value) {
    return false;
  }

  if (value.includes('..') || value.includes('\\')) {
    return false;
  }

  if (/^[a-zA-Z]:/.test(value)) {
    return false;
  }

  if (value.startsWith('/')) {
    return false;
  }

  return true;
};

const getContentType = (extension?: string): string => {
  switch ((extension || '').toLowerCase()) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'gif':
      return 'image/gif';
    case 'webp':
      return 'image/webp';
    case 'svg':
      return 'image/svg+xml';
    case 'mp4':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'ogg':
      return 'video/ogg';
    case 'mov':
      return 'video/quicktime';
    case 'avi':
      return 'video/x-msvideo';
    default:
      return 'application/octet-stream';
  }
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    const resolvedParams = await params;
    const requestPath = resolvedParams.path
      .map((segment) => segment.trim())
      .filter(Boolean)
      .join('/');

    if (!isSafeRelativePath(requestPath)) {
      return NextResponse.json({ error: '非法文件路径' }, { status: 400 });
    }

    const publicDir = normalize(join(process.cwd(), 'public'));
    const filePath = normalize(join(publicDir, requestPath));

    if (!isPathInside(filePath, publicDir)) {
      return NextResponse.json({ error: '非法文件路径' }, { status: 400 });
    }

    const fileStats = await stat(filePath).catch(() => null);
    if (!fileStats || !fileStats.isFile()) {
      return NextResponse.json({ error: '文件不存在' }, { status: 404 });
    }

    const fileBuffer = await readFile(filePath);
    const extension = requestPath.split('.').pop();
    const contentType = getContentType(extension);

    return new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Content-Length': fileBuffer.length.toString(),
      },
    });
  } catch (error) {
    console.error('静态文件读取失败:', error);
    return NextResponse.json({ error: '内部服务器错误' }, { status: 500 });
  }
}
