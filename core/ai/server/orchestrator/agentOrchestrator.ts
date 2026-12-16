import {
  AgentRequestScope,
  ChatExportRef,
  ChatMessage,
  ServerRequestContext,
  ToolExecutionRecord,
} from '../../types';
import { referenceResolver } from '../retrieval/referenceResolver';
import { retrievalPlanner } from '../retrieval/retrievalPlanner';
import { contextBudgetManager } from '../retrieval/contextBudgetManager';
import { memoryManager } from '../memory/memoryManager';
import { toolRegistry } from '../protocol/toolRegistry';
import { legacyActionAdapter } from '../protocol/legacyActionAdapter';
import { answerVerifier } from '../verifier/answerVerifier';
import { chatServer } from '../../geminiServer';
import { buildAgentSystemPrompt } from '../prompt/systemPrompt';
import { extractAgentActions } from '../../agentActionDispatcher';
import {
  buildExportTable,
  describeExport,
  detectExportIntent,
  normalizeExportRef,
} from '../export/chatExport';

export interface AgentOrchestratorInput {
  query: string;
  history: ChatMessage[];
  attachments?: any[];
  teacherName?: string;
  model?: string;
  /** Nhận từng đoạn văn bản AI khi stream */
  onDelta?: (text: string) => void;
}

export interface AgentOrchestratorOutput {
  success: boolean;
  content: string;
  actionsExecuted: ToolExecutionRecord[];
  /** Action chưa có tool trên server, client phải tự thực thi bằng executeAgentAction */
  clientActions: Array<{ action: string; params: Record<string, unknown> }>;
  /** File client có thể tải qua /api/ai/export */
  exports: ChatExportRef[];
  trace: {
    requestId: string;
    intent: string;
    modules: string[];
    latencyMs: number;
    resolvedQuery: string;
    factCount: number;
  };
  error?: string;
}

export class AgentOrchestrator {
  async processRequest(
    input: AgentOrchestratorInput,
    context: ServerRequestContext
  ): Promise<AgentOrchestratorOutput> {
    const startTime = Date.now();
    const hasAttachments = Boolean(input.attachments && input.attachments.length > 0);

    const requestScope: AgentRequestScope = {
      requestId: context.requestId,
      userId: context.uid,
      sessionId: context.sessionId,
      startedAt: startTime,
      // Chừa ~8s cho thực thi action + trả kết quả trước mốc 60s của Vercel
      deadlineAt: startTime + 52000,
      maxToolCalls: 5,
      maxIterations: 3,
      usedToolCalls: 0,
      usedIterations: 0,
      status: 'active',
    };

    try {
      // 0. Yêu cầu xuất file rõ ràng: dựng số liệu trực tiếp, không gọi Gemini (không thể timeout)
      const exportRef = hasAttachments ? null : detectExportIntent(input.query);
      if (exportRef) {
        const table = await buildExportTable(exportRef, context);
        const content = describeExport(exportRef, table);
        input.onDelta?.(content);
        return {
          success: true,
          content,
          actionsExecuted: [],
          clientActions: [],
          exports: [exportRef],
          trace: {
            requestId: context.requestId,
            intent: `export:${exportRef.kind}`,
            modules: [exportRef.kind],
            latencyMs: Date.now() - startTime,
            resolvedQuery: input.query,
            factCount: table.rows.length,
          },
        };
      }

      // 1. Phân giải tham chiếu ngữ cảnh đa lượt
      const referenceResult = referenceResolver.resolve(
        input.query,
        input.history || [],
        context
      );

      // 2. Lập kế hoạch truy xuất bối cảnh (Retrieval Plan)
      const plan = retrievalPlanner.plan(referenceResult, hasAttachments);

      // 3. Thực thi truy xuất dữ liệu song song qua Server Repositories
      const [facts, memories] = await Promise.all([
        retrievalPlanner.executePlan(plan, context, input.teacherName),
        plan.requiresMemory
          ? memoryManager.getConfirmedLongTermMemories(context).catch((err) => {
              console.warn('[AgentOrchestrator] Bỏ qua bộ nhớ do lỗi truy xuất:', err?.message || err);
              return [];
            })
          : Promise.resolve([]),
      ]);

      // 4. Xây dựng bối cảnh: facts (đã xếp phân hệ liên quan lên đầu) + bộ nhớ dài hạn
      const formattedFacts = contextBudgetManager.formatFactsToPrompt(facts);

      // 5. System instruction: dữ liệu đầy đủ + lịch 2 tuần + nguyên tắc "hành động trước, hỏi sau"
      //    + danh mục action kèm tham số (thiếu danh mục là lý do AI phải hỏi lại)
      const systemInstruction = buildAgentSystemPrompt({
        now: new Date(),
        teacherName: input.teacherName,
        resolvedQuery: referenceResult.resolvedQuery || input.query,
        temporalHint: referenceResult.temporalFocus?.description,
        formattedFacts,
        memories: memories.map((m) => ({ category: m.category, content: m.content })),
      });

      // 6. Lịch sử: 16 tin gần nhất để giữ mạch hội thoại; bỏ tệp đính kèm cũ (đã được trả lời)
      const conversationMessages: ChatMessage[] = [
        ...(input.history || []).slice(-16).map((m) => ({ ...m, attachments: undefined })),
        {
          role: 'user',
          content: input.query,
          attachments: input.attachments,
        },
      ];

      // 7. Gọi Gemini Reasoning Server
      const llmResponse = await chatServer({
        messages: conversationMessages,
        systemInstruction,
        model: input.model as any,
        temperature: 0.2, // Nhiệt độ thấp để cấu trúc dữ liệu và số liệu chuẩn xác
      }, {
        deadlineAt: requestScope.deadlineAt,
        onDelta: input.onDelta,
      });

      if (!llmResponse.success || !llmResponse.data) {
        throw new Error(llmResponse.error || 'AI không thể phản hồi.');
      }

      const rawResponseText = llmResponse.data;

      // 8. Trích xuất và điều phối thực thi Actions / Tool Calls
      const { cleanContent, commands } = extractAgentActions(rawResponseText);
      const actionsExecuted: ToolExecutionRecord[] = [];
      const clientActions: AgentOrchestratorOutput['clientActions'] = [];
      const exports: ChatExportRef[] = [];
      let actionConfirmationText = '';

      if (commands.length > 0) {
        for (const cmd of commands) {
          if (cmd.action === 'EXPORT_FILE') {
            const ref = normalizeExportRef(cmd.params || {});
            if (ref) exports.push(ref);
            continue;
          }
          const execRecord = await legacyActionAdapter.dispatchLegacyAction(
            cmd.action,
            cmd.params || {},
            context
          );
          if (!execRecord) {
            clientActions.push({ action: cmd.action, params: cmd.params || {} });
            continue;
          }
          requestScope.usedToolCalls++;
          actionsExecuted.push(execRecord);

          if (execRecord.status === 'completed') {
            const msg = (execRecord.result as any)?.message || `Thực thi ${cmd.action} thành công.`;
            actionConfirmationText += `\n\n> ✅ **Hệ thống xác nhận:** ${msg}`;
          } else if (execRecord.status === 'awaiting_confirmation') {
            const msg = (execRecord.result as any)?.message || `Yêu cầu xác nhận cho thao tác ${cmd.action}.`;
            actionConfirmationText += `\n\n> ⚠️ **Yêu cầu xác nhận:** ${msg}`;
          } else {
            actionConfirmationText += `\n\n> ❌ **Lỗi thực thi:** ${execRecord.error || 'Không thể thực thi thao tác.'}`;
          }
        }
      }

      // 9. Answer Verification Guard
      const finalContent = (cleanContent || rawResponseText) + actionConfirmationText;
      const verification = answerVerifier.verify(finalContent, facts);
      if (!verification.verified && verification.errors.length > 0) {
        console.warn('[AgentOrchestrator] Answer verification warning:', verification.errors);
      }

      requestScope.status = 'completed';

      return {
        success: true,
        content: finalContent,
        actionsExecuted,
        clientActions,
        exports,
        trace: {
          requestId: context.requestId,
          intent: plan.intent,
          modules: plan.modules,
          latencyMs: Date.now() - startTime,
          resolvedQuery: referenceResult.resolvedQuery,
          factCount: facts.length,
        },
      };
    } catch (err: any) {
      console.error('[AgentOrchestrator] Lỗi xử lý yêu cầu:', err);
      requestScope.status = 'failed';
      return {
        success: false,
        content: `Rất tiếc, đã có lỗi xảy ra khi xử lý yêu cầu của Thầy/Cô: ${err?.message || 'Lỗi hệ thống nội bộ.'}`,
        actionsExecuted: [],
        clientActions: [],
        exports: [],
        trace: {
          requestId: context.requestId,
          intent: 'error',
          modules: [],
          latencyMs: Date.now() - startTime,
          resolvedQuery: input.query,
          factCount: 0,
        },
        error: err?.message,
      };
    }
  }
}

export const agentOrchestrator = new AgentOrchestrator();
