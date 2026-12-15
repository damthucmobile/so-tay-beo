import { ServerRequestContext, VerifiedToolDefinition } from '../../types';

export class ToolPolicyEngine {
  /**
   * Kiểm tra xem một công cụ có được phép thực thi tự động trong request hiện tại hay không
   */
  canExecuteAutomatically(
    tool: VerifiedToolDefinition,
    context: ServerRequestContext
  ): { allowed: boolean; reason?: string } {
    if (!context.uid) {
      return { allowed: false, reason: 'Yêu cầu không có UID người dùng đã xác thực.' };
    }

    // Các hành động destructive bắt buộc phải có sự xác nhận của người dùng
    if (tool.category === 'destructive' || tool.requiresConfirmation) {
      return {
        allowed: false,
        reason: `Hành động mang tính chất thay đổi quan trọng (${tool.name}) cần người dùng xác nhận rõ ràng.`,
      };
    }

    return { allowed: true };
  }
}

export const toolPolicyEngine = new ToolPolicyEngine();
