import { isFastCasualQuery } from '../../globalContextAggregator';
import { ContextFact, RetrievalPlanResult, ServerRequestContext } from '../../types';
import { ResolvedReferenceResult } from './referenceResolver';
import { teachingProvider } from './providers/teachingProvider';
import { spendingProvider } from './providers/spendingProvider';
import { healthProvider } from './providers/healthProvider';
import { travelProvider } from './providers/travelProvider';
import { classProvider } from './providers/classProvider';
import { scheduleProvider } from './providers/scheduleProvider';
import { incomeProvider } from './providers/incomeProvider';

function stripDiacritics(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

export class RetrievalPlanner {
  /**
   * Phân tích câu hỏi và lập kế hoạch truy xuất bối cảnh
   */
  plan(
    referenceResult: ResolvedReferenceResult,
    hasAttachments: boolean = false
  ): RetrievalPlanResult {
    const query = referenceResult.resolvedQuery.toLowerCase();

    // 1. Fast-path: Câu chào hỏi hoặc cảm ơn ngắn
    if (isFastCasualQuery(query) && !hasAttachments) {
      return {
        intent: 'casual_greeting',
        modules: [],
        queries: [],
        requiresMemory: false,
        requiresConversationHistory: false,
        confidence: 1.0,
      };
    }

    // 2. Luôn nạp ĐẦY ĐỦ mọi phân hệ: dữ liệu của một người dùng nhỏ so với cửa sổ ngữ cảnh
    //    của Gemini, và bỏ sót phân hệ là nguyên nhân chính khiến AI phải hỏi lại.
    //    Bộ nhận diện từ khóa chỉ dùng để xếp phân hệ liên quan lên đầu (ưu tiên khi cắt bớt).
    const q = stripDiacritics(query);
    const isCost = /(tien|chi tieu|het bao nhieu|gia|chi phi|ton bao nhieu|ngan sach|luong|mua|hoa don|tiet kiem)/.test(q);
    const isMeal = /(an gi|mon gi|thuc don|goi y mon|bua sang|bua trua|bua toi|uong gi|nau gi)/.test(q);
    const signals: Array<[string, boolean]> = [
      ['health', isMeal || hasAttachments || /(suc khoe|benh|kham|xet nghiem|huyet ap|chi so|men gan|calo|thuoc|can nang|tap|workout)/.test(q)],
      ['spending', isCost && !isMeal],
      ['teaching', /(tiet|day|tkb|thoi khoa bieu|truong|nghi|doi tiet|ranh|trong|giao vien|lich)/.test(q)],
      ['class', /(hoc sinh|lop|si so|gia su|hoc vien|hoc phi|thu lao)/.test(q)],
      ['schedule', /(lich hen|hen|khach|1-1|kem rieng)/.test(q)],
      ['income', /(thu nhap|thu lao|da tra|chua tra|cho thanh toan|khach hang)/.test(q)],
      ['travel', /(du lich|chuyen di|di choi|nghi duong|ve may bay|khach san|hanh ly|ve que)/.test(q)],
    ];
    const ALL = ['teaching', 'class', 'schedule', 'income', 'spending', 'health', 'travel'];
    const primary = signals.filter(([, hit]) => hit).map(([m]) => m);
    const modules = [...primary, ...ALL.filter((m) => !primary.includes(m))];
    const month = referenceResult.temporalFocus?.month;
    const queries: RetrievalPlanResult['queries'] = modules.map((m) => ({
      module: m,
      operation: 'provideFacts',
      params: m === 'spending' || m === 'income' ? { month } : {},
      limit: 100,
    }));

    return {
      intent: primary.length > 0 ? `focus:${primary.join(',')}` : 'general',
      modules,
      queries,
      requiresMemory: true,
      requiresConversationHistory: true,
      confidence: primary.length > 0 ? 0.9 : 0.6,
    };
  }

  /**
   * Thực thi truy xuất dữ liệu song song qua các Provider theo đúng kế hoạch
   */
  async executePlan(
    plan: RetrievalPlanResult,
    context: ServerRequestContext,
    teacherName?: string
  ): Promise<ContextFact[]> {
    if (plan.modules.length === 0) {
      return [];
    }

    const tasks: Promise<ContextFact[]>[] = [];

    for (const mod of plan.modules) {
      switch (mod) {
        case 'teaching':
          tasks.push(teachingProvider.provideFacts(context, teacherName));
          break;
        case 'spending':
          tasks.push(
            spendingProvider.provideFacts(
              context,
              (plan.queries.find((q) => q.module === 'spending')?.params?.month as string) || undefined
            )
          );
          break;
        case 'health':
          tasks.push(healthProvider.provideFacts(context));
          break;
        case 'travel':
          tasks.push(travelProvider.provideFacts(context));
          break;
        case 'class':
          tasks.push(classProvider.provideFacts(context));
          break;
        case 'schedule':
          tasks.push(scheduleProvider.provideFacts(context));
          break;
        case 'income':
          tasks.push(
            incomeProvider.provideFacts(
              context,
              (plan.queries.find((q) => q.module === 'income')?.params?.month as string) || undefined
            )
          );
          break;
      }
    }

    const settled = await Promise.allSettled(tasks);
    const facts: ContextFact[] = [];

    settled.forEach((res) => {
      if (res.status === 'fulfilled') {
        facts.push(...res.value);
      } else {
        console.warn('[RetrievalPlanner] Lỗi truy vấn module provider:', res.reason);
      }
    });

    return facts;
  }
}

export const retrievalPlanner = new RetrievalPlanner();
