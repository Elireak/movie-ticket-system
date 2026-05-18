/**
 * 前端文件上传相关工具。
 */
export class ImageUploadUtils {
  /**
   * 安全获取时间戳，避免 updatedAt 类型不稳定导致异常。
   */
  static getSafeTimestamp(updatedAt: unknown): number {
    if (!updatedAt) {
      return Date.now();
    }

    if (updatedAt instanceof Date) {
      return updatedAt.getTime();
    }

    if (
      typeof updatedAt === 'object' &&
      updatedAt !== null &&
      'getTime' in updatedAt &&
      typeof (updatedAt as { getTime?: unknown }).getTime === 'function'
    ) {
      return (updatedAt as { getTime: () => number }).getTime();
    }

    if (typeof updatedAt === 'string' || typeof updatedAt === 'number') {
      return new Date(updatedAt).getTime();
    }

    return Date.now();
  }

  /**
   * 生成图片 URL，并加时间戳避免缓存。
   */
  static getImageUrlWithTimestamp(imageUrl?: string, timestamp?: number): string {
    if (!imageUrl) {
      return '';
    }

    const normalizedUrl = imageUrl.startsWith('/') ? imageUrl.slice(1) : imageUrl;
    if (normalizedUrl.startsWith('api/static/')) {
      return `/${normalizedUrl}`;
    }

    const ts = timestamp || Date.now();
    return `/api/static/${normalizedUrl}?v=${ts}`;
  }

  /**
   * 强制刷新图片 URL。
   */
  static forceRefreshImageUrl(imageUrl?: string): string {
    return this.getImageUrlWithTimestamp(imageUrl, Date.now());
  }

  /**
   * 判断图片 URL 是否为常见图片格式。
   */
  static isValidImageUrl(imageUrl?: string): boolean {
    if (!imageUrl) {
      return false;
    }

    return /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(imageUrl);
  }

  /**
   * 校验图片 MIME 类型。
   */
  static isValidImageFile(file: File): boolean {
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    return validTypes.includes(file.type);
  }

  /**
   * 校验文件大小（MB）。
   */
  static isValidFileSize(file: File, maxSizeMB: number): boolean {
    return file.size <= maxSizeMB * 1024 * 1024;
  }

  /**
   * 上传按钮展示文案。
   */
  static getTypeDisplayName(type: string): string {
    const typeNames = {
      poster: '上传海报',
      trailer: '上传预告片',
      actor: '上传演员头像',
      cinema: '上传影院图片',
      avatar: '上传头像',
      idCardFront: '上传证件',
      idCardBack: '上传证件',
      businessLicense: '上传证件',
      idcard: '上传身份证照片',
      license: '上传营业执照',
    };

    return typeNames[type as keyof typeof typeNames] || '上传图片';
  }

  /**
   * 上传大小限制（MB）。
   */
  static getMaxFileSizeMB(type: string): number {
    const sizes = {
      poster: 5,
      trailer: 100,
      actor: 2,
      cinema: 3,
      avatar: 3,
      idCardFront: 5,
      idCardBack: 5,
      businessLicense: 5,
      idcard: 5,
      license: 5,
    };

    return sizes[type as keyof typeof sizes] || 5;
  }
}
