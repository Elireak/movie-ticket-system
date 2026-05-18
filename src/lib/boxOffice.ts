const YI = 100000000;
const WAN = 10000;

export type FormatBoxOfficeOptions = {
  zeroText?: string;
};

const normalizeToNumber = (value: number | string | null | undefined): number => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return 0;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
};

const formatNumber = (value: number): string => value.toFixed(2).replace(/\.?0+$/, '');

export const normalizeBoxOffice = (value: number | string | null | undefined): number => {
  const normalized = normalizeToNumber(value);
  return normalized > 0 ? normalized : 0;
};

export const formatBoxOffice = (
  value: number | string | null | undefined,
  options: FormatBoxOfficeOptions = {}
): string => {
  const normalized = normalizeBoxOffice(value);
  const zeroText = options.zeroText ?? '0元';

  if (normalized <= 0) {
    return zeroText;
  }

  if (normalized >= YI) {
    return `${formatNumber(normalized / YI)}亿`;
  }

  if (normalized >= WAN) {
    return `${formatNumber(normalized / WAN)}万`;
  }

  if (Number.isInteger(normalized)) {
    return `${normalized}元`;
  }

  return `${formatNumber(normalized)}元`;
};

export const increaseBoxOffice = (
  current: number | string | null | undefined,
  amount: number | string | null | undefined
): number => normalizeBoxOffice(current) + normalizeBoxOffice(amount);

export const decreaseBoxOffice = (
  current: number | string | null | undefined,
  amount: number | string | null | undefined
): number => Math.max(0, normalizeBoxOffice(current) - normalizeBoxOffice(amount));
