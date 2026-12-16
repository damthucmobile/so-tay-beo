import { ChatExportFormat, ChatExportKind, ChatExportRef } from './types';

export function buildExportFileName(
  kind: ChatExportKind,
  month: string,
  fmt: ChatExportFormat,
  type: ChatExportRef['type'] = 'all'
): string {
  const base =
    kind === 'income' ? 'thu-nhap-1-1' : type === 'expense' ? 'chi-tieu' : type === 'income' ? 'khoan-thu' : 'thu-chi';
  return `${base}-${month}.${fmt}`;
}

/** Chuẩn hóa tham số xuất file (từ khối agent_action hoặc từ request tải về) */
export function normalizeExportRef(params: Record<string, unknown>): ChatExportRef | null {
  const kind: ChatExportKind = params.kind === 'income' ? 'income' : 'spending';
  const month = typeof params.month === 'string' && /^\d{4}-\d{2}$/.test(params.month) ? params.month : null;
  if (!month) return null;
  const fmt: ChatExportFormat = params.format === 'csv' ? 'csv' : 'xlsx';
  const type = params.type === 'expense' || params.type === 'income' ? params.type : 'all';
  return { kind, month, format: fmt, type, fileName: buildExportFileName(kind, month, fmt, type) };
}

/** Tải file đã chuẩn bị trong tin nhắn AI (dựng mới từ dữ liệu hiện tại trên server) */
export async function downloadChatExport(ref: ChatExportRef, idToken: string): Promise<void> {
  const res = await fetch('/api/ai/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(ref),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error(json?.error || `Không thể tải file (mã lỗi ${res.status}).`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = ref.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
