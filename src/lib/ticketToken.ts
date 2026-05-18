import crypto from 'crypto';

type TicketTokenPayload = {
  v: 1;
  orderId: string;
  iat: number;
};

type ParsedTicketToken =
  | {
      valid: true;
      orderId: string;
      issuedAt: number;
    }
  | {
      valid: false;
      reason: string;
    };

const getTicketSecret = (): string =>
  process.env.TICKET_QR_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  process.env.SESSION_SECRET ||
  'dev-ticket-qr-secret-change-this';

const signPayload = (payloadSegment: string): string =>
  crypto.createHmac('sha256', getTicketSecret()).update(payloadSegment).digest('base64url');

export const createTicketToken = (orderId: string): string => {
  const normalizedOrderId = orderId.trim();
  const payload: TicketTokenPayload = {
    v: 1,
    orderId: normalizedOrderId,
    iat: Date.now(),
  };

  const payloadSegment = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(payloadSegment);
  return `${payloadSegment}.${signature}`;
};

export const parseTicketToken = (token: string): ParsedTicketToken => {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: '取票码为空' };
  }

  const segments = token.split('.');
  if (segments.length !== 2) {
    return { valid: false, reason: '取票码格式错误' };
  }

  const [payloadSegment, signature] = segments;
  if (!payloadSegment || !signature) {
    return { valid: false, reason: '取票码格式错误' };
  }

  const expectedSignature = signPayload(payloadSegment);
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (
    providedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return { valid: false, reason: '取票码签名无效' };
  }

  try {
    const payloadRaw = Buffer.from(payloadSegment, 'base64url').toString('utf8');
    const payload = JSON.parse(payloadRaw) as TicketTokenPayload;

    if (payload.v !== 1) {
      return { valid: false, reason: '取票码版本无效' };
    }

    if (!payload.orderId || typeof payload.orderId !== 'string') {
      return { valid: false, reason: '取票码订单信息无效' };
    }

    const normalizedOrderId = payload.orderId.trim();
    if (!normalizedOrderId) {
      return { valid: false, reason: '取票码订单信息无效' };
    }

    if (!Number.isFinite(payload.iat)) {
      return { valid: false, reason: '取票码时间信息无效' };
    }

    return {
      valid: true,
      orderId: normalizedOrderId,
      issuedAt: payload.iat,
    };
  } catch {
    return { valid: false, reason: '取票码解析失败' };
  }
};
