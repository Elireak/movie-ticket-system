'use client';

/* eslint-disable @next/next/no-img-element */

import { ChangeEvent, ReactNode, useId, useState } from 'react';
import { ImageUploadUtils } from '@/lib/uploadUtils';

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

interface FileUploadProps {
  type?: UploadType;
  onUpload?: (fileUrl: string) => void;
  onFileSelect?: (file: File) => void;
  currentFile?: string;
  entityId?: string;
  accept?: string;
  maxSize?: number;
  showText?: boolean;
  children?: ReactNode;
  className?: string;
}

const imageTypes: UploadType[] = [
  'poster',
  'actor',
  'cinema',
  'avatar',
  'idCardFront',
  'idCardBack',
  'businessLicense',
  'idcard',
  'license',
];

const isImageUploadType = (type: UploadType): boolean => imageTypes.includes(type);

export default function FileUpload({
  type = 'poster',
  onUpload,
  onFileSelect,
  currentFile,
  entityId,
  accept,
  maxSize,
  showText = true,
  children,
  className,
}: FileUploadProps) {
  const inputId = useId();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const maxFileSize = maxSize ?? ImageUploadUtils.getMaxFileSizeMB(type);
  const inputAccept = accept ?? (type === 'trailer' ? 'video/*' : 'image/*');

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    if (!ImageUploadUtils.isValidFileSize(file, maxFileSize)) {
      setError(`文件大小不能超过 ${maxFileSize}MB`);
      event.target.value = '';
      return;
    }

    if (isImageUploadType(type) && !ImageUploadUtils.isValidImageFile(file)) {
      setError('请选择有效的图片文件（支持 JPG、PNG、GIF、WebP）');
      event.target.value = '';
      return;
    }

    setError('');

    if (onFileSelect) {
      onFileSelect(file);
      return;
    }

    if (!onUpload) {
      return;
    }

    setUploading(true);
    try {
      const params = new URLSearchParams({
        type,
        entityId: entityId ?? 'unknown',
        fileName: file.name,
      });
      if (currentFile && isImageUploadType(type)) {
        params.set('oldFileUrl', currentFile);
      }

      const response = await fetch(`/api/upload-simple?${params.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'no-cache',
        },
        body: await file.arrayBuffer(),
      });

      if (!response.ok) {
        const text = await response.text();
        let message = '上传失败';
        try {
          const payload = JSON.parse(text) as { error?: string };
          message = payload.error || message;
        } catch {
          if (text) {
            message = text;
          }
        }
        throw new Error(message);
      }

      const data = (await response.json()) as { fileUrl: string };
      const fileUrl = isImageUploadType(type)
        ? ImageUploadUtils.forceRefreshImageUrl(data.fileUrl)
        : data.fileUrl;

      onUpload(fileUrl);
    } catch (uploadError) {
      console.error('文件上传失败:', uploadError);
      setError(uploadError instanceof Error ? uploadError.message : '上传失败，请重试');
    } finally {
      setUploading(false);
    }
  };

  if (children && !showText) {
    return (
      <div className={className}>
        <input
          id={inputId}
          type="file"
          accept={inputAccept}
          className="hidden"
          disabled={uploading}
          onChange={(event) => {
            void handleFileChange(event);
          }}
        />
        <label htmlFor={inputId} className="cursor-pointer">
          {children}
        </label>
        {error && <p className="text-red-600 text-sm mt-2">{error}</p>}
      </div>
    );
  }

  return (
    <div className={`space-y-2 ${className || ''}`}>
      {currentFile && showText && (
        <div className="mb-4">
          <p className="text-sm text-gray-600 mb-2">当前文件：</p>
          {isImageUploadType(type) ? (
            <img
              src={ImageUploadUtils.getImageUrlWithTimestamp(currentFile, Date.now())}
              alt="当前文件"
              className="w-32 h-32 object-cover rounded-lg border border-gray-300"
              onError={(event) => {
                event.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <div className="bg-gray-100 p-3 rounded border border-gray-300 text-sm text-gray-700 truncate">
              {currentFile}
            </div>
          )}
        </div>
      )}

      <div>
        <input
          id={inputId}
          type="file"
          accept={inputAccept}
          className="hidden"
          disabled={uploading}
          onChange={(event) => {
            void handleFileChange(event);
          }}
        />
        <label
          htmlFor={inputId}
          className={`inline-block px-4 py-2 rounded-lg transition ${
            uploading
              ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
              : 'bg-red-600 text-white hover:bg-red-700 cursor-pointer'
          }`}
        >
          {uploading ? '上传中...' : ImageUploadUtils.getTypeDisplayName(type)}
        </label>
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {showText && (
        <p className="text-xs text-gray-500">
          最大文件大小：{maxFileSize}MB
          {type === 'trailer' ? '（支持 MP4/AVI/MOV）' : '（支持 JPG/PNG/GIF/WebP）'}
        </p>
      )}
    </div>
  );
}
