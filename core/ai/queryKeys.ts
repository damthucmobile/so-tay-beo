/**
 * TanStack React Query Keys Factory cho AI Agent 2.0 (Sổ Tay Béo)
 * Tập trung toàn bộ query keys theo chuẩn phân cấp type-safe, sạch và dễ bảo trì
 */

export const aiQueryKeys = {
  all: ['ai'] as const,

  // Lịch sử phiên hội thoại
  sessions: (userId?: string | null) =>
    [...aiQueryKeys.all, 'sessions', userId || 'anonymous'] as const,

  sessionDetail: (sessionId: string, userId?: string | null) =>
    [...aiQueryKeys.sessions(userId), 'detail', sessionId] as const,

  // Trạng thái AI Agent
  agent: () => [...aiQueryKeys.all, 'agent'] as const,

  agentExecution: (sessionId: string, queryId?: string) =>
    [...aiQueryKeys.agent(), 'execution', sessionId, queryId || 'latest'] as const,
};
