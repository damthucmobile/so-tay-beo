import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthToken } from '@/core/ai/server/authGuard';

/**
 * Bắt buộc request có Firebase ID Token hợp lệ (header Authorization: Bearer <idToken>).
 * Trả về uid đã xác thực, hoặc NextResponse 401 để route trả về ngay.
 *
 * Dùng cho mọi API route riêng tư. Không bao giờ tin userId gửi trong body/form.
 */
export async function requireUser(
  req: NextRequest
): Promise<{ uid: string; email?: string } | NextResponse> {
  const result = await verifyAuthToken(req.headers.get('authorization'));
  if (!result) {
    return NextResponse.json(
      { success: false, error: 'Chưa đăng nhập hoặc phiên đăng nhập đã hết hạn.' },
      { status: 401 }
    );
  }
  return { uid: result.uid, email: result.email };
}

/**
 * Cho phép gọi từ máy chủ nội bộ (cron) bằng CRON_SECRET, hoặc từ người dùng đã đăng nhập.
 */
export async function requireUserOrCron(
  req: NextRequest
): Promise<{ uid?: string; isCron: boolean } | NextResponse> {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers.get('authorization') === `Bearer ${cronSecret}`) {
    return { isCron: true };
  }
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  return { uid: user.uid, isCron: false };
}
