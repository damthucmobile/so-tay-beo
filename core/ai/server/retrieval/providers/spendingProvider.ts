import { format } from 'date-fns';
import { expenseRepository } from '../../repositories/expenses/expenseRepository';
import { ContextFact, ServerRequestContext } from '../../../types';
import { ExpenseItem } from '@/features/spending/types';

export class SpendingProvider {
  async provideFacts(
    context: ServerRequestContext,
    targetMonth?: string
  ): Promise<ContextFact[]> {
    const month = targetMonth || format(new Date(), 'yyyy-MM');
    const [expenses, budget] = await Promise.all([
      expenseRepository.getMonthlyExpenses(month, context),
      expenseRepository.getMonthlyBudget(month, context),
    ]);

    // TÍNH TOÁN XÁC ĐỊNH BẰNG TYPESCRIPT (DETERMINISTIC MATH)
    let totalExpense = 0;
    let totalIncome = 0;
    const categoryTotals: Record<string, number> = {};

    for (const item of expenses) {
      const amount = Number(item.amount) || 0;
      if (item.type === 'income') {
        totalIncome += amount;
      } else {
        totalExpense += amount;
        categoryTotals[item.category] = (categoryTotals[item.category] || 0) + amount;
      }
    }

    const netSavings = totalIncome - totalExpense;
    const totalBudget = budget?.totalBudget || 0;
    const remainingBudget = totalBudget > 0 ? totalBudget - totalExpense : null;

    const facts: ContextFact[] = [];

    facts.push({
      id: `fact_spending_summary_${month}`,
      module: 'spending',
      source: 'expenses',
      type: 'object',
      value: {
        month,
        totalExpense,
        totalIncome,
        netSavings,
        totalBudget,
        remainingBudget,
        transactionCount: expenses.length,
        categoryTotals,
      },
      metadata: {
        month,
        hasBudget: totalBudget > 0,
        isOverBudget: remainingBudget !== null && remainingBudget < 0,
      },
    });

    // Toàn bộ giao dịch trong tháng (kèm id để AI sửa/xóa đúng bản ghi), mới nhất trước
    const recentItems = [...expenses]
      .sort((x: ExpenseItem, y: ExpenseItem) =>
        `${y.date} ${y.time || ''}`.localeCompare(`${x.date} ${x.time || ''}`)
      )
      .slice(0, 200)
      .map((e: ExpenseItem) => ({
      id: e.id,
      date: e.date,
      time: e.time,
      description: e.description,
      amount: e.amount,
      type: e.type || 'expense',
      category: e.category,
    }));

    facts.push({
      id: `fact_spending_recent_${month}`,
      module: 'spending',
      source: 'expenses',
      type: 'object',
      value: recentItems,
    });

    return facts;
  }
}

export const spendingProvider = new SpendingProvider();
