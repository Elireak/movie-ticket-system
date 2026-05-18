import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { api } from '@/lib/data';
import { User } from '@/types';

export type AuthRole = User['role'];

export const getAuthenticatedUser = async (
  request: NextRequest
): Promise<User | null> => {
  const session = getSessionFromRequest(request);
  if (!session) {
    return null;
  }

  const user = await api.getUserById(session.userId);
  if (!user || user.status === 'deactivated') {
    return null;
  }

  return user;
};

export const unauthorizedResponse = (message = '未登录'): NextResponse =>
  NextResponse.json({ error: message }, { status: 401 });

export const forbiddenResponse = (message = '无权访问'): NextResponse =>
  NextResponse.json({ error: message }, { status: 403 });

type AuthGuardResult =
  | { user: User; response?: never }
  | { user?: never; response: NextResponse };

export const requireAuth = async (
  request: NextRequest,
  unauthorizedMessage = '未登录'
): Promise<AuthGuardResult> => {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return { response: unauthorizedResponse(unauthorizedMessage) };
  }

  return { user };
};

export const requireRole = async (
  request: NextRequest,
  roles: AuthRole[],
  options?: {
    unauthorizedMessage?: string;
    forbiddenMessage?: string;
  }
): Promise<AuthGuardResult> => {
  const authResult = await requireAuth(request, options?.unauthorizedMessage);
  if (authResult.response) {
    return authResult;
  }

  if (!roles.includes(authResult.user.role)) {
    return {
      response: forbiddenResponse(options?.forbiddenMessage || '无权访问'),
    };
  }

  return authResult;
};
