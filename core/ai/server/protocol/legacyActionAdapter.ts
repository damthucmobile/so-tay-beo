import { ServerRequestContext, ToolExecutionRecord } from '../../types';
import { toolRegistry } from './toolRegistry';
import { toolExecutionEngine } from './toolExecutionEngine';

export class LegacyActionAdapter {
  /**
   * Ánh xạ hành động kiểu cũ (ví dụ: CREATE_EXPENSE, RECORD_HEALTH_METRIC) sang Tool Registry.
   * Trả về null khi action chưa có tool trên server: orchestrator sẽ chuyển lệnh về client
   * để chạy bằng executeAgentAction, tuyệt đối không báo thành công khi chưa ghi dữ liệu.
   */
  async dispatchLegacyAction(
    actionName: string,
    params: Record<string, unknown>,
    context: ServerRequestContext
  ): Promise<ToolExecutionRecord | null> {
    const normalizedName = actionName.toLowerCase();
    const tool = toolRegistry.get(normalizedName);

    if (tool) {
      return toolExecutionEngine.executeTool(tool, params, context);
    }

    // Action chưa có tool trên server: giao lại cho client thực thi
    return null;
  }
}

export const legacyActionAdapter = new LegacyActionAdapter();
