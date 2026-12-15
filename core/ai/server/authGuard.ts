import { NextRequest } from 'next/server';
import * as admin from 'firebase-admin';
import { adminApp } from '@/core/firebase/admin';
import { ServerRequestContext } from '../types';

/**
 * Xác thực Firebase ID Token từ Authorization Header (Bearer token)
 * Tuyệt đối không chấp nhận UID truyền tự do trong request body
 */
export async function verifyAuthToken(
  authHeader?: string | null
): Promise<{ uid: string; email?: string; authTime?: number } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return null;
  }

  if (!adminApp) {
    console.error('[AuthGuard] Firebase Admin App chưa được cấu hình.');
    return null;
  }

  try {
    const decodedToken = await admin.auth(adminApp).verifyIdToken(idToken);
    return {
      uid: decodedToken.uid,
      email: decodedToken.email,
      authTime: decodedToken.auth_time,
    };
  } catch (error: any) {
    console.warn('[AuthGuard] Lỗi xác thực Firebase ID Token:', error?.message || error);
    return null;
  }
}

/**
 * Khởi tạo ServerRequestContext với UID đã xác thực
 */
export function createServerRequestContext(
  req: NextRequest,
  verifiedUid: string,
  sessionId?: string,
  authTime?: number,
  email?: string
): ServerRequestContext {
  const timezone = req.headers.get('x-timezone') || 'Asia/Ho_Chi_Minh';
  const locale = req.headers.get('x-locale') || 'vi-VN';
  const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const effectiveSessionId = sessionId || `session_${Date.now()}`;

  return {
    uid: verifiedUid,
    email,
    sessionId: effectiveSessionId,
    requestId,
    timezone,
    locale,
    authTime,
  };
}
