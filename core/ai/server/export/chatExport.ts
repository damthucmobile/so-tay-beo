import * as XLSX from 'xlsx';
import { format } from 'date-fns';
import { adminDb } from '@/core/firebase/admin';
import { COLLECTIONS } from '@/core/firebase/db/constants';
import { ChatExportFormat, ChatExportKind, ChatExportRef, ServerRequestContext } from '../../types';
import { buildExportFileName } from '../../chatExportShared';
export { normalizeExportRef } from '../../chatExportShared';
import { expenseRepository } from '../repositories/expenses/expenseRepository';
import { parseExplicitMonth } from '../retrieval/referenceResolver';
import { DEFAULT_FINANCE_CATEGORIES } from '@/features/spending/types';
import { IncomeTransaction } from '@/features/income/types';

function stripDiacritics(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Tiền mặt',
  transfer: 'Chuyển khoản',
  card: 'Thẻ',
  e_wallet: 'Ví điện tử',
};

/**
 * Nhận diện yêu cầu xuất file rõ ràng ("xuất excel chi tiêu tháng 11") để trả file ngay,
 * không cần gọi Gemini (nhanh, không bao giờ timeout, số liệu chính xác tuyệt đối).
 */
export function detectExportIntent(query: string, now: Date = new Date()): ChatExportRef | null {
  const q = stripDiacritics(query);
  const wantsExport =
    /(xuat|tai ve|tai xuong|download|export|trich xuat)/.test(q) ||
    /(file|tep|bang tinh)\s*(excel|xlsx|csv)/.test(q);
  const hasFormat = /(excel|xlsx|csv|bang tinh|file|tep)/.test(q);
  if (!wantsExport || !hasFormat) return null;

  let kind: ChatExportKind;
  let type: ChatExportRef['type'] = 'all';
  if (/(thu nhap|day 1-1|1-1|khach hang)/.test(q)) {
    kind = 'income';
  } else if (/(chi tieu|chi phi|thu chi|khoan chi|khoan thu|so thu)/.test(q)) {
    kind = 'spending';
    if (/(chi tieu|chi phi|khoan chi)/.test(q) && !/(thu chi|khoan thu)/.test(q)) type = 'expense';
    else if (/khoan thu/.test(q) && !/khoan chi/.test(q)) type = 'income';
  } else {
    return null;
  }

  const lower = query.toLowerCase();
  let month = parseExplicitMonth(lower, now) || parseExplicitMonth(q, now);
  if (!month) {
    const d = new Date(now);
    if (/thang truoc|thang vua roi/.test(q)) d.setMonth(d.getMonth() - 1);
    month = format(d, 'yyyy-MM');
  }
  const fmt: ChatExportFormat = /csv/.test(q) ? 'csv' : 'xlsx';
  return { kind, month, format: fmt, type, fileName: buildExportFileName(kind, month, fmt, type) };
}

interface ExportTable {
  sheetName: string;
  headers: string[];
  rows: (string | number)[][];
  summary: Array<[string, string | number]>;
}

async function buildSpendingTable(ref: ChatExportRef, context: ServerRequestContext): Promise<ExportTable> {
  const all = await expenseRepository.getMonthlyExpenses(ref.month, context);
  const items = all
    .filter((e) => ref.type === 'all' || (e.type || 'expense') === ref.type)
    .sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`));

  // Danh mục tự tạo của người dùng (nếu có) để hiển thị tên tiếng Việt
  const labels: Record<string, string> = {};
  for (const c of DEFAULT_FINANCE_CATEGORIES) labels[c.id] = c.label;
  if (adminDb) {
    const snap = await adminDb
      .collection(COLLECTIONS.EXPENSE_CATEGORIES)
      .where('userId', '==', context.uid)
      .limit(200)
      .get()
      .catch(() => null);
    snap?.docs.forEach((d) => {
      const data = d.data() as { id?: string; label?: string };
      if (data.label) labels[data.id || d.id] = data.label;
    });
  }

  let totalExpense = 0;
  let totalIncome = 0;
  const rows = items.map((e, i) => {
    const amount = Number(e.amount) || 0;
    const isIncome = e.type === 'income';
    if (isIncome) totalIncome += amount;
    else totalExpense += amount;
    const [y, m, d] = (e.date || '').split('-');
    return [
      i + 1,
      d && m && y ? `${d}/${m}/${y}` : e.date,
      e.time || '',
      isIncome ? 'Thu' : 'Chi',
      labels[e.category] || e.category || '',
      e.description || '',
      amount,
      PAYMENT_LABELS[e.paymentMethod || ''] || e.paymentMethod || '',
      e.notes || '',
    ];
  });

  const summary: ExportTable['summary'] = [];
  if (ref.type !== 'income') summary.push(['Tổng chi', totalExpense]);
  if (ref.type !== 'expense') summary.push(['Tổng thu', totalIncome]);
  if (ref.type === 'all') summary.push(['Chênh lệch (thu − chi)', totalIncome - totalExpense]);
  summary.push(['Số giao dịch', items.length]);

  return {
    sheetName: ref.type === 'expense' ? 'Chi tiêu' : ref.type === 'income' ? 'Khoản thu' : 'Thu chi',
    headers: ['STT', 'Ngày', 'Giờ', 'Loại', 'Danh mục', 'Nội dung', 'Số tiền (VNĐ)', 'Thanh toán', 'Ghi chú'],
    rows,
    summary,
  };
}

async function buildIncomeTable(ref: ChatExportRef, context: ServerRequestContext): Promise<ExportTable> {
  if (!adminDb) throw new Error('Máy chủ chưa kết nối cơ sở dữ liệu.');
  const snap = await adminDb
    .collection(COLLECTIONS.INCOME_TRANSACTIONS)
    .where('userId', '==', context.uid)
    .limit(2000)
    .get();
  const items = snap.docs
    .map((d) => ({ ...(d.data() as IncomeTransaction), id: d.id }))
    .filter((t) => (t.date || '').startsWith(ref.month))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  let paid = 0;
  let pending = 0;
  const rows = items.map((t, i) => {
    const amount = Number(t.amount) || 0;
    if (t.status === 'Đã trả') paid += amount;
    else pending += amount;
    const [y, m, d] = (t.date || '').split('-');
    return [i + 1, d && m && y ? `${d}/${m}/${y}` : t.date, t.clientName || '', t.serviceName || '', amount, t.status || '', t.notes || ''];
  });

  return {
    sheetName: 'Thu nhập 1-1',
    headers: ['STT', 'Ngày', 'Khách hàng', 'Dịch vụ', 'Số tiền (VNĐ)', 'Trạng thái', 'Ghi chú'],
    rows,
    summary: [
      ['Đã nhận', paid],
      ['Chưa thanh toán', pending],
      ['Tổng', paid + pending],
      ['Số giao dịch', items.length],
    ],
  };
}

export async function buildExportTable(ref: ChatExportRef, context: ServerRequestContext): Promise<ExportTable> {
  return ref.kind === 'income' ? buildIncomeTable(ref, context) : buildSpendingTable(ref, context);
}

/** Dựng file nhị phân (xlsx) hoặc văn bản (csv có BOM để Excel đọc đúng tiếng Việt) */
export function renderExportFile(ref: ChatExportRef, table: ExportTable): { body: Buffer; contentType: string } {
  const [y, m] = ref.month.split('-');
  const title = `${table.sheetName} tháng ${m}/${y}`;
  const aoa: (string | number)[][] = [
    [title],
    [],
    table.headers,
    ...table.rows,
    [],
    ...table.summary.map(([k, v]) => ['', k, v]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(ref.format === 'csv' ? [table.headers, ...table.rows] : aoa);

  if (ref.format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    return { body: Buffer.from('﻿' + csv, 'utf-8'), contentType: 'text/csv; charset=utf-8' };
  }

  const amountCol = table.headers.findIndex((h) => h.startsWith('Số tiền'));
  ws['!cols'] = table.headers.map((h, i) => ({
    wch: i === amountCol ? 16 : h === 'Nội dung' || h === 'Ghi chú' ? 32 : h === 'STT' ? 5 : 14,
  }));
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: table.headers.length - 1 } }];
  // Định dạng số tiền có dấu phân cách hàng nghìn
  for (let r = 3; r < aoa.length; r++) {
    for (let c = 0; c < table.headers.length; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (cell && cell.t === 'n' && (c === amountCol || (r >= 3 + table.rows.length && c === 2))) cell.z = '#,##0';
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, table.sheetName);
  const body = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return {
    body,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
}

const vnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(n)}đ`;

/** Câu trả lời ngắn kèm số liệu chính để hiển thị cạnh nút tải */
export function describeExport(ref: ChatExportRef, table: ExportTable): string {
  const [y, m] = ref.month.split('-');
  const what = ref.kind === 'income' ? 'thu nhập dạy 1-1' : table.sheetName.toLowerCase();
  if (table.rows.length === 0) {
    return `Tháng **${m}/${y}** chưa có giao dịch ${what} nào, file xuất ra sẽ chỉ có tiêu đề cột. Thầy/Cô kiểm tra lại tháng giúp em nhé.`;
  }
  const lines = table.summary.map(([k, v]) => `- ${k}: **${k === 'Số giao dịch' ? v : vnd(Number(v))}**`);
  return `Em đã chuẩn bị file ${ref.format === 'csv' ? 'CSV' : 'Excel'} ${what} tháng **${m}/${y}**:\n\n${lines.join('\n')}\n\nBấm nút bên dưới để tải về.`;
}
