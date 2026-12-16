'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { gemini } from '../geminiClient';
import { aiQueryKeys } from '../queryKeys';
import { auth } from '@/core/firebase';
import { ChatAttachment, ChatExportRef, ChatMessage } from '../types';
import { normalizeExportRef } from '../chatExportShared';
import {
  extractAgentActions,
  executeAgentAction,
  AgentActionCommand,
} from '../agentActionDispatcher';
import { useTravelStore } from '@/features/travel/stores/useTravelStore';
import { useSpendingStore } from '@/features/spending/stores/useSpendingStore';

export interface SendAgentMessageParams {
  query: string;
  history?: ChatMessage[];
  attachments?: ChatAttachment[];
  sessionId?: string;
  teacherName?: string;
  model?: string;
  /** Nhận từng đoạn văn bản khi AI đang trả lời */
  onDelta?: (text: string) => void;
}

/** Lỗi agent do quá thời gian chờ: gọi lại đường dự phòng cũng sẽ timeout */
export class AgentTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AgentTimeoutError';
  }
}

export interface SendAgentMessageResult {
  rawContent: string;
  cleanContent: string;
  actionNotifications: string;
  hasActions: boolean;
  finalText: string;
  exports: ChatExportRef[];
  trace?: any;
}

/**
 * Custom React Query Hook cho AI Agent 2.0 (Sổ Tay Béo)
 * Sử dụng TanStack useMutation để quản lý vòng đời request, trạng thái loading (isPending)
 * hoàn toàn tự động và an toàn 100%, bảo đảm không bao giờ bị kẹt loading.
 */
export function useAIAgent() {
  const queryClient = useQueryClient();

  const mutation = useMutation<SendAgentMessageResult, Error, SendAgentMessageParams>({
    mutationKey: aiQueryKeys.agent(),
    mutationFn: async (params) => {
      // 1. Lấy ID Token từ Firebase Auth hiện tại
      const idToken = await auth?.currentUser?.getIdToken().catch(() => null);

      if (!idToken) {
        throw new Error('Chưa đăng nhập hoặc phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.');
      }

      // 2. Gửi request tới /api/ai/agent qua gemini.agent()
      const agentRes = await gemini.agent({
        query: params.query,
        history: params.history || [],
        attachments: params.attachments,
        sessionId: params.sessionId,
        teacherName: params.teacherName,
        model: params.model,
        idToken,
        onDelta: params.onDelta,
      });

      if (agentRes?.timedOut) {
        throw new AgentTimeoutError(agentRes.error || 'Máy chủ AI xử lý quá thời gian chờ (timeout).');
      }

      if (!agentRes || !agentRes.success || !agentRes.data) {
        throw new Error(agentRes?.error || 'Không nhận được phản hồi từ AI Agent 2.0.');
      }

      const resText = agentRes.data;

      // 3. Thực thi các hành động server chưa hỗ trợ (clientActions) và khối lệnh còn sót trong văn bản
      const { cleanContent, commands: textCommands } = extractAgentActions(resText);
      const exports: ChatExportRef[] = [...(agentRes.exports || [])];
      const commands = [
        ...((agentRes.clientActions || []) as AgentActionCommand[]),
        ...textCommands,
      ].filter((cmd) => {
        if (cmd.action !== 'EXPORT_FILE') return true;
        const ref = normalizeExportRef((cmd.params || {}) as Record<string, unknown>);
        if (ref) exports.push(ref);
        return false;
      });
      const serverActionDone = (agentRes.actionsExecuted || []).some(
        (a: any) => a?.status === 'completed'
      );
      let actionNotifications = '';

      if (commands.length > 0 || serverActionDone) {
        const uid = auth?.currentUser?.uid;
        for (const cmd of commands) {
          const actionResult = await executeAgentAction(cmd, uid);
          if (actionResult.success) {
            actionNotifications += `\n\n> ✅ **Hệ thống xác nhận:** ${actionResult.message}`;
          } else {
            actionNotifications += `\n\n> ⚠️ **Thông báo:** ${actionResult.message}`;
          }
        }

        // Tự động làm mới store chuyến đi và chi tiêu khi có hành động (server hoặc client)
        if (uid) {
          useTravelStore.getState().fetchTrips(uid);
          useSpendingStore.getState().initStore(uid);
        }
      }

      const finalText = (cleanContent || resText) + actionNotifications;

      return {
        rawContent: resText,
        cleanContent: cleanContent || resText,
        actionNotifications,
        hasActions: commands.length > 0 || serverActionDone,
        finalText,
        exports,
        trace: agentRes.trace,
      };
    },
    onSuccess: (data, variables) => {
      // Khi gửi tin nhắn thành công, invalidate query liên quan để cập nhật cache
      if (variables.sessionId) {
        queryClient.invalidateQueries({
          queryKey: aiQueryKeys.sessionDetail(variables.sessionId, auth?.currentUser?.uid),
        });
      }
    },
  });

  return {
    sendAgentMessage: mutation.mutateAsync,
    isPending: mutation.isPending,
    isSuccess: mutation.isSuccess,
    isError: mutation.isError,
    error: mutation.error?.message || null,
    data: mutation.data,
    reset: mutation.reset,
  };
}
