import { COLLECTIONS } from '@/core/firebase/db/constants';
import { ExpenseItem, MonthlyBudget } from '@/features/spending/types';
import { ServerRequestContext } from '../../../types';
import { BaseAdminRepository } from '../baseAdminRepository';
import { IRepositoryAccessPolicy } from '../accessPolicy';
import { adminDb } from '@/core/firebase/admin';

export interface ExpenseRecord extends ExpenseItem {
  userId: string;
}

/**
 * Access Policy cho Ngân sách tháng: ID tài liệu dạng `${userId}_${month}`
 */
class BudgetAccessPolicy implements IRepositoryAccessPolicy<MonthlyBudget & { userId?: string }> {
  buildUserQuery(
    query: FirebaseFirestore.Query,
    context: ServerRequestContext
  ): FirebaseFirestore.Query {
    return query.where('userId', '==', context.uid);
  }

  async canRead(
    document: MonthlyBudget & { userId?: string },
    context: ServerRequestContext
  ): Promise<boolean> {
    return Boolean(document && document.userId === context.uid);
  }

  async canWrite(context: ServerRequestContext): Promise<boolean> {
    return Boolean(context && context.uid);
  }
}

export class ExpenseRepository extends BaseAdminRepository<ExpenseRecord> {
  constructor() {
    super(COLLECTIONS.EXPENSES);
  }

  /**
   * Lấy danh sách giao dịch trong một tháng xác định (YYYY-MM)
   */
  async getMonthlyExpenses(
    yearMonth: string,
    context: ServerRequestContext
  ): Promise<ExpenseRecord[]> {
    // Không dùng findMany (giới hạn 100 bản ghi và fallback khi thiếu index không lọc theo tháng
    // → tổng tiền sai). Lọc chủ sở hữu bằng 'in' (uid + email cho dữ liệu cũ) — không cần
    // index composite — rồi lọc tháng trong bộ nhớ.
    if (!adminDb || !context.uid) return [];
    const owners = [context.uid, ...(context.email ? [context.email] : [])];
    const snap = await adminDb
      .collection(COLLECTIONS.EXPENSES)
      .where('userId', 'in', owners)
      .limit(5000)
      .get();

    return snap.docs
      .map((d) => ({ ...(d.data() as ExpenseRecord), id: d.id }))
      .filter((e) => typeof e.date === 'string' && e.date.startsWith(yearMonth))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }

  /**
   * Lấy cấu hình ngân sách tháng của người dùng
   */
  async getMonthlyBudget(
    yearMonth: string,
    context: ServerRequestContext
  ): Promise<MonthlyBudget | null> {
    if (!adminDb || !context.uid) return null;

    const budgetDocId = `${context.uid}_${yearMonth}`;
    const snap = await adminDb.collection(COLLECTIONS.EXPENSE_BUDGETS).doc(budgetDocId).get();

    if (!snap.exists) return null;
    const data = snap.data() as MonthlyBudget;

    // Kiểm tra quyền sở hữu ID
    if (data.userId && data.userId !== context.uid) {
      return null;
    }

    return { id: snap.id, ...data };
  }
}

export const expenseRepository = new ExpenseRepository();
