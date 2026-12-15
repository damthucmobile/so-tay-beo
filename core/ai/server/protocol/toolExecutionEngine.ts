import { ServerRequestContext, ToolExecutionRecord, VerifiedToolDefinition } from '../../types';
import { toolPolicyEngine } from './toolPolicyEngine';

export class ToolExecutionEngine {
  private executedOperations: Map<string, ToolExecutionRecord> = new Map();

  /**
   * Thực thi một tool với bảo vệ Timeout và Idempotency theo operationId
   */
  async executeTool(
    tool: VerifiedToolDefinition,
    params: Record<string, unknown>,
    context: ServerRequestContext,
    customOperationId?: string
  ): Promise<ToolExecutionRecord> {
    const operationId = customOperationId || `op_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const paramsHash = JSON.stringify(params);

    // 1. Kiểm tra Idempotency: nếu operationId đã hoàn thành thì trả về ngay kết quả đã lưu
    const existing = this.executedOperations.get(operationId);
    if (existing && existing.status === 'completed') {
      return existing;
    }

    // 2. Kiểm tra Policy
    const policyCheck = toolPolicyEngine.canExecuteAutomatically(tool, context);
    if (!policyCheck.allowed) {
      const pendingRecord: ToolExecutionRecord = {
        operationId,
        requestId: context.requestId,
        userId: context.uid,
        action: tool.name,
        paramsHash,
        status: 'awaiting_confirmation',
        result: {
          requiresConfirmation: true,
          message: policyCheck.reason,
          proposedParams: params,
        },
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      this.executedOperations.set(operationId, pendingRecord);
      return pendingRecord;
    }

    // 3. Thực thi tool với timeout 5000ms
    const record: ToolExecutionRecord = {
      operationId,
      requestId: context.requestId,
      userId: context.uid,
      action: tool.name,
      paramsHash,
      status: 'running',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    try {
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Thao tác ${tool.name} vượt quá thời gian chờ (5s)`)), 5000)
      );

      const result = await Promise.race([tool.execute(params, context), timeoutPromise]);

      record.status = 'completed';
      record.result = result;
      record.updatedAt = Date.now();
    } catch (err: any) {
      record.status = 'failed';
      record.error = err?.message || 'Lỗi không xác định khi thực thi tool';
      record.updatedAt = Date.now();
    }

    this.executedOperations.set(operationId, record);
    return record;
  }
}

export const toolExecutionEngine = new ToolExecutionEngine();
