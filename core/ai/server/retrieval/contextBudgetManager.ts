import { ContextFact } from '../../types';

/**
 * Định dạng facts thành prompt trong giới hạn ngân sách token.
 *
 * - JSON gọn (không thụt lề) để tiết kiệm token.
 * - Facts đến theo thứ tự ưu tiên (phân hệ liên quan đến câu hỏi đứng trước).
 *   Khi vượt ngân sách, bỏ nguyên fact ở cuối thay vì cắt ngang giữa chừng,
 *   và ghi rõ fact nào bị lược để AI không kết luận sai là "không có dữ liệu".
 */
export class ContextBudgetManager {
  private readonly maxContextTokens: number;

  // Gemini Flash có cửa sổ ngữ cảnh rất lớn; 30k token đủ chứa toàn bộ dữ liệu cá nhân
  // của một người dùng thông thường mà vẫn giữ độ trễ và chi phí hợp lý.
  constructor(maxTokens: number = 30000) {
    this.maxContextTokens = maxTokens;
  }

  /** Ước lượng thô cho tiếng Việt: ~3 ký tự / token */
  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 3);
  }

  formatFactsToPrompt(facts: ContextFact[]): string {
    if (!facts || facts.length === 0) {
      return '(Chưa ghi nhận dữ liệu liên quan trên hệ thống)';
    }

    const blocks: string[] = [];
    const omitted: string[] = [];
    let used = 0;

    for (const fact of facts) {
      const body = typeof fact.value === 'string' ? fact.value : JSON.stringify(fact.value);
      const block = `[${fact.module.toUpperCase()} · ${fact.id}]\n${body}`;
      const cost = this.estimateTokens(block);

      if (used + cost > this.maxContextTokens) {
        omitted.push(fact.id);
        continue;
      }
      blocks.push(block);
      used += cost;
    }

    if (omitted.length > 0) {
      console.warn(
        `[ContextBudgetManager] Vượt ngân sách ~${this.maxContextTokens} token, lược ${omitted.length} fact: ${omitted.join(', ')}`
      );
      blocks.push(
        `(Đã lược bớt do giới hạn độ dài: ${omitted.join(', ')}. Dữ liệu này CÓ tồn tại; nếu cần, nói rõ là chưa xem được chi tiết thay vì nói "không có".)`
      );
    }

    return blocks.join('\n\n');
  }
}

export const contextBudgetManager = new ContextBudgetManager();
