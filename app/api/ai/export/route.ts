import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthToken, createServerRequestContext } from '@/core/ai/server/authGuard';
import { buildExportTable, normalizeExportRef, renderExportFile } from '@/core/ai/server/export/chatExport';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * POST /api/ai/export — dựng file Excel/CSV từ tham số đã lưu trong tin nhắn AI.
 * Body: { kind: 'spending'|'income', month: 'YYYY-MM', format: 'xlsx'|'csv', type? }
 * Dữ liệu luôn đọc mới theo UID trong ID Token, không nhận UID từ body.
 */
export async function POST(req: NextRequest) {
  const auth = await verifyAuthToken(req.headers.get('authorization'));
  if (!auth) {
    return NextResponse.json({ success: false, error: 'Chưa đăng nhập hoặc phiên đã hết hạn.' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const ref = normalizeExportRef(body || {});
  if (!ref) {
    return NextResponse.json({ success: false, error: 'Tham số xuất file không hợp lệ.' }, { status: 400 });
  }

  try {
    const context = createServerRequestContext(req, auth.uid, undefined, auth.authTime, auth.email);
    const table = await buildExportTable(ref, context);
    const { body: file, contentType } = renderExportFile(ref, table);
    return new Response(new Uint8Array(file), {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${ref.fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    console.error('[API /api/ai/export] Lỗi dựng file:', err);
    return NextResponse.json({ success: false, error: 'Không thể tạo file, vui lòng thử lại.' }, { status: 500 });
  }
}
