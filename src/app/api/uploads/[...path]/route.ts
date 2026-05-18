import { NextRequest, NextResponse } from 'next/server';
import { readFile, stat } from 'fs/promises';
import { join, normalize, sep } from 'path';

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]) => {
  if (isDev) {
    console.log(...args);
  }
};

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

const getContentType = (ext?: string): string => {
  const mimeTypes: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    avi: 'video/x-msvideo',
    ogg: 'video/ogg',
  };

  return mimeTypes[ext || ''] || 'application/octet-stream';
};

const resolveExistingFilePath = async (requestPath: string): Promise<string | null> => {
  const publicDir = normalize(join(process.cwd(), 'public'));
  const uploadsDir = normalize(join(publicDir, 'uploads'));

  const candidates: Array<{ filePath: string; parentDir: string }> = [
    {
      filePath: normalize(join(publicDir, requestPath)),
      parentDir: publicDir,
    },
    {
      filePath: normalize(join(uploadsDir, requestPath)),
      parentDir: uploadsDir,
    },
  ];

  for (const candidate of candidates) {
    if (!isPathInside(candidate.filePath, candidate.parentDir)) {
      continue;
    }

    try {
      const fileStat = await stat(candidate.filePath);
      if (fileStat.isFile()) {
        return candidate.filePath;
      }
    } catch {
      continue;
    }
  }

  return null;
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

    debugLog('API Uploads 请求路径:', requestPath);

    const filePath = await resolveExistingFilePath(requestPath);
    if (!filePath) {
      debugLog('API Uploads 文件不存在:', requestPath);
      return NextResponse.json({ error: '文件不存在' }, { status: 404 });
    }

    const fileBuffer = await readFile(filePath);
    const ext = requestPath.split('.').pop()?.toLowerCase();
    const contentType = getContentType(ext);

    return new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000',
      },
    });
  } catch (error) {
    console.error('读取文件失败:', error);
    return NextResponse.json({ error: '读取文件失败' }, { status: 500 });
  }
}
