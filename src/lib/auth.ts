import { createHmac, timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { User } from '@/types';

const DEV_FALLBACK_AUTH_SECRET = 'dev-auth-secret-change-me';

export const SESSION_COOKIE_NAME = 'movie_ticket_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

type SessionRole = User['role'];

type SignedSessionPayload = {
  userId: string;
  role: SessionRole;
  exp: number;
};

export type AuthSession = {
  userId: string;
  role: SessionRole;
};

const getAuthSecret = (): string => {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('缺少 AUTH_SECRET 环境变量');
  }

  return DEV_FALLBACK_AUTH_SECRET;
};

const sign = (payloadPart: string): string =>
  createHmac('sha256', getAuthSecret()).update(payloadPart).digest('base64url');

const isSessionRole = (role: unknown): role is SessionRole =>
  role === 'admin' || role === 'customer' || role === 'cinema';

const parseSignedPayload = (token: string): SignedSessionPayload | null => {
  const [payloadPart, signaturePart] = token.split('.');
  if (!payloadPart || !signaturePart) {
    return null;
  }

  const expected = sign(payloadPart);
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const providedBuffer = Buffer.from(signaturePart, 'utf8');

  if (expectedBuffer.length !== providedBuffer.length) {
    return null;
  }
  if (!timingSafeEqual(expectedBuffer, providedBuffer)) {
    return null;
  }

  try {
    const payloadJson = Buffer.from(payloadPart, 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as Partial<SignedSessionPayload>;

    if (
      typeof payload.userId !== 'string' ||
      !payload.userId ||
      !isSessionRole(payload.role) ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }

    if (payload.exp <= Date.now()) {
      return null;
    }

    return {
      userId: payload.userId,
      role: payload.role,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
};

export const createSessionToken = (session: AuthSession): string => {
  const payload: SignedSessionPayload = {
    ...session,
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  };
  const payloadPart = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signaturePart = sign(payloadPart);
  return `${payloadPart}.${signaturePart}`;
};

export const getSessionFromRequest = (request: NextRequest): AuthSession | null => {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }

  const payload = parseSignedPayload(token);
  if (!payload) {
    return null;
  }

  return {
    userId: payload.userId,
    role: payload.role,
  };
};

export const attachSessionCookie = (response: NextResponse, session: AuthSession): void => {
  const token = createSessionToken(session);
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
};

export const clearSessionCookie = (response: NextResponse): void => {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
};

export const sanitizeUser = (user: User): Omit<User, 'password'> => {
  const { password, ...safeUser } = user;
  void password;
  return safeUser;
};

