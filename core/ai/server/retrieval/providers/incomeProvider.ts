import { adminDb } from '@/core/firebase/admin';
import { COLLECTIONS } from '@/core/firebase/db/constants';
import { ContextFact, ServerRequestContext } from '../../../types';
import { IncomeTransaction } from '@/features/income/types';
import { Customer } from '@/features/schedule/types';

/**
 * Thu nhập dạy 1-1 / tự do (collection `transactions`) và danh bạ khách hàng.
 * Khác với khoản "thu" trong Chi tiêu đời sống (`expenses` type=income).
 */
export class IncomeProvider {
  async provideFacts(context: ServerRequestContext, month?: string): Promise<ContextFact[]> {
    if (!adminDb) return [];
    const targetMonth = month || new Date().toISOString().slice(0, 7);

    const [txSnap, customerSnap] = await Promise.all([
      adminDb
        .collection(COLLECTIONS.INCOME_TRANSACTIONS)
        .where('userId', '==', context.uid)
        .limit(1000)
        .get(),
      adminDb.collection(COLLECTIONS.CUSTOMERS).where('userId', '==', context.uid).limit(300).get(),
    ]);

    const all = txSnap.docs.map((d) => ({ ...(d.data() as IncomeTransaction), id: d.id }));
    const inMonth = all.filter((t) => (t.date || '').startsWith(targetMonth));
    const paid = inMonth.filter((t) => t.status === 'Đã trả');
    const sum = (arr: IncomeTransaction[]) => arr.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const pendingAll = all.filter((t) => t.status !== 'Đã trả');

    const facts: ContextFact[] = [
      {
        id: `fact_income_freelance_${targetMonth}`,
        module: 'income',
        source: 'transactions',
        type: 'object',
        value: {
          note: 'Thu nhập dạy 1-1/tự do (không gồm thù lao lớp học thêm và không gồm khoản thu trong sổ chi tiêu)',
          month: targetMonth,
          paidTotal: sum(paid),
          pendingInMonthTotal: sum(inMonth) - sum(paid),
          pendingAllTimeTotal: sum(pendingAll),
          transactions: inMonth
            .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
            .map((t) => ({
              date: t.date,
              clientName: t.clientName,
              serviceName: t.serviceName,
              amount: t.amount,
              status: t.status,
            })),
        },
      },
    ];

    if (!customerSnap.empty) {
      facts.push({
        id: 'fact_income_customers',
        module: 'income',
        source: 'customers',
        type: 'object',
        value: customerSnap.docs.map((d) => {
          const c = d.data() as Customer;
          return { name: c.name, phone: c.phone, group: c.group, notes: c.notes };
        }),
      });
    }

    return facts;
  }
}

export const incomeProvider = new IncomeProvider();
