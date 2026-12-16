import { format, addDays, addWeeks, addMonths, startOfWeek, endOfWeek, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';
import { ChatMessage, ServerRequestContext } from '../../types';

export interface ResolvedReferenceResult {
  originalQuery: string;
  resolvedQuery: string;
  activeEntity?: {
    type: 'class' | 'trip' | 'teacher' | 'appointment';
    name: string;
    id?: string;
  };
  temporalFocus?: {
    isoDate?: string;
    month?: string; // YYYY-MM
    dayOfWeek?: string;
    description: string;
  };
}

/**
 * "tháng 11", "tháng 11/2025", "t11", "tháng 3 năm 2025" → YYYY-MM.
 * Không có năm: lấy lần gần nhất đã qua hoặc đang diễn ra (tháng 11 khi đang ở tháng 12 → năm nay;
 * tháng 12 khi đang ở tháng 1 → năm ngoái).
 */
export function parseExplicitMonth(lower: string, now: Date = new Date()): string | null {
  const m = lower.match(/(?:tháng|thang|\bt)\s*(\d{1,2})(?:\s*(?:\/|-|năm|nam)\s*(\d{4}))?(?!\d)/);
  if (!m) return null;
  const month = Number(m[1]);
  if (month < 1 || month > 12) return null;
  let year = m[2] ? Number(m[2]) : now.getFullYear();
  if (!m[2] && month > now.getMonth() + 1) year -= 1;
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Conversation Reference Resolver
 * Phân giải đại từ ("cái đó", "lớp này"), thời gian tương đối ("tháng sau", "ngày mai", "thứ sáu tới")
 * dựa trên lịch sử hội thoại gần nhất và mốc thời gian thực tế
 */
export class ReferenceResolver {
  resolve(
    query: string,
    history: ChatMessage[],
    context: ServerRequestContext
  ): ResolvedReferenceResult {
    const trimmed = query.trim();
    let resolved = trimmed;
    const now = new Date();

    // 1. Phân giải mốc thời gian tương đối
    let temporalFocus: ResolvedReferenceResult['temporalFocus'] = undefined;

    const lower = trimmed.toLowerCase();
    if (lower.includes('hôm nay')) {
      temporalFocus = {
        isoDate: format(now, 'yyyy-MM-dd'),
        month: format(now, 'yyyy-MM'),
        description: 'hôm nay',
      };
    } else if (lower.includes('ngày mai')) {
      const tomorrow = addDays(now, 1);
      temporalFocus = {
        isoDate: format(tomorrow, 'yyyy-MM-dd'),
        month: format(tomorrow, 'yyyy-MM'),
        description: 'ngày mai',
      };
    } else if (lower.includes('tháng sau') || lower.includes('tháng tới')) {
      const nextMonth = addMonths(now, 1);
      temporalFocus = {
        month: format(nextMonth, 'yyyy-MM'),
        description: `tháng ${format(nextMonth, 'MM/yyyy')}`,
      };
      resolved = resolved.replace(/tháng sau|tháng tới/gi, `tháng ${format(nextMonth, 'MM/yyyy')}`);
    } else if (lower.includes('tháng này') || lower.includes('tháng hiện tại')) {
      temporalFocus = {
        month: format(now, 'yyyy-MM'),
        description: `tháng ${format(now, 'MM/yyyy')}`,
      };
    } else if (lower.includes('tháng trước') || lower.includes('tháng vừa rồi')) {
      const prevMonth = addMonths(now, -1);
      temporalFocus = {
        month: format(prevMonth, 'yyyy-MM'),
        description: `tháng ${format(prevMonth, 'MM/yyyy')}`,
      };
      resolved = resolved.replace(/tháng trước|tháng vừa rồi/gi, `tháng ${format(prevMonth, 'MM/yyyy')}`);
    } else if (parseExplicitMonth(lower, now)) {
      const month = parseExplicitMonth(lower, now)!;
      temporalFocus = { month, description: `tháng ${month.slice(5)}/${month.slice(0, 4)}` };
    } else if (lower.includes('tuần sau') || lower.includes('tuần tới')) {
      const nextWeek = addWeeks(now, 1);
      temporalFocus = {
        description: `tuần từ ${format(startOfWeek(nextWeek, { weekStartsOn: 1 }), 'dd/MM')} đến ${format(endOfWeek(nextWeek, { weekStartsOn: 1 }), 'dd/MM')}`,
      };
    }

    // 2. Phân giải thực thể (Active Entity) từ lượt chat gần nhất của người dùng hoặc model
    let activeEntity: ResolvedReferenceResult['activeEntity'] = undefined;

    // Tìm entity trong các tin nhắn gần nhất
    const recentMessages = history.slice(-4);
    for (let i = recentMessages.length - 1; i >= 0; i--) {
      const text = recentMessages[i].content;
      // Nhận diện tên lớp: 6A1, 9B, 10A2, Toán 10...
      const classMatch = text.match(/\b(lớp\s+)?([6-9]|1[0-2])[A-Za-z][0-9]?\b/i);
      if (classMatch) {
        activeEntity = {
          type: 'class',
          name: classMatch[0].replace(/^lớp\s+/i, '').toUpperCase(),
        };
        break;
      }

      // Nhận diện chuyến đi
      const tripMatch = text.match(/chuyến đi\s+([^,.\n]+)/i);
      if (tripMatch) {
        activeEntity = {
          type: 'trip',
          name: tripMatch[1].trim(),
        };
        break;
      }
    }

    // Nếu người dùng hỏi đại từ "cái đó", "lớp đó", "chuyến đó" -> Thay thế bằng tên entity thực
    if (activeEntity) {
      if (lower.includes('cái đó') || lower.includes('lớp này') || lower.includes('lớp đó')) {
        resolved = resolved.replace(/cái đó|lớp này|lớp đó/gi, `lớp ${activeEntity.name}`);
      } else if (lower.includes('chuyến đó') || lower.includes('chuyến đi này')) {
        resolved = resolved.replace(/chuyến đó|chuyến đi này/gi, `chuyến đi "${activeEntity.name}"`);
      }
    }

    return {
      originalQuery: trimmed,
      resolvedQuery: resolved,
      activeEntity,
      temporalFocus,
    };
  }
}

export const referenceResolver = new ReferenceResolver();
