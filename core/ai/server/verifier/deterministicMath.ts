export interface FinancialSummaryMath {
  totalExpense: number;
  totalIncome: number;
  netSavings: number;
  remainingBudget: number | null;
}

export class DeterministicMathEngine {
  /**
   * Tính toán thu chi và ngân sách hoàn toàn bằng code TypeScript xác định
   */
  calculateFinancialSummary(
    items: Array<{ amount: number | string; type?: string }>,
    totalBudget: number = 0
  ): FinancialSummaryMath {
    let totalExpense = 0;
    let totalIncome = 0;

    for (const item of items) {
      const amount = Number(item.amount) || 0;
      if (item.type === 'income') {
        totalIncome += amount;
      } else {
        totalExpense += amount;
      }
    }

    const netSavings = totalIncome - totalExpense;
    const remainingBudget = totalBudget > 0 ? totalBudget - totalExpense : null;

    return {
      totalExpense,
      totalIncome,
      netSavings,
      remainingBudget,
    };
  }

  /**
   * Format số tiền sang định dạng tiền Việt Nam chuẩn
   */
  formatVND(amount: number): string {
    return `${amount.toLocaleString('vi-VN')} đ`;
  }
}

export const deterministicMathEngine = new DeterministicMathEngine();
