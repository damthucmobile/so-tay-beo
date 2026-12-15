import { ContextFact, VerificationReport } from '../../types';

export class AnswerVerifier {
  verify(answer: string, facts: ContextFact[]): VerificationReport {
    const usedFactIds: string[] = [];
    const errors: string[] = [];

    // 1. Quét các Fact ID đã được sử dụng
    for (const fact of facts) {
      if (answer.toLowerCase().includes(fact.module.toLowerCase())) {
        usedFactIds.push(fact.id);
      }
    }

    // 2. Kiểm tra tính nhất quán số liệu tài chính nếu có fact spending
    const spendingFact = facts.find((f) => f.module === 'spending' && f.type === 'object');
    if (spendingFact && typeof spendingFact.value === 'object') {
      const summary = spendingFact.value as any;
      if (summary.totalExpense !== undefined) {
        // Kiểm tra xem câu trả lời có nhận nhầm lương thành chi tiêu không
        if (
          summary.totalIncome > 0 &&
          answer.toLowerCase().includes('chi tiêu') &&
          answer.includes(summary.totalIncome.toLocaleString('vi-VN'))
        ) {
          errors.push(
            'Phát hiện nhầm lẫn: Số tiền thu nhập/lương bị nhắc đến như một khoản chi tiêu trong câu trả lời.'
          );
        }
      }
    }

    return {
      verified: errors.length === 0,
      usedFactIds,
      missingFactIds: [],
      errors,
      checkedAt: Date.now(),
    };
  }
}

export const answerVerifier = new AnswerVerifier();
