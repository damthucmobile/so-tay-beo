import { MemoryItem, ServerRequestContext } from '../../types';
import { memoryRepository } from './memoryRepository';

export class MemoryManager {
  /**
   * Lấy danh sách ký ức dài hạn đã được xác nhận của người dùng
   */
  async getConfirmedLongTermMemories(context: ServerRequestContext): Promise<MemoryItem[]> {
    return memoryRepository.getConfirmedMemories(context);
  }

  /**
   * Đề xuất một ký ức mới do AI suy luận (Trạng thái: PENDING, không tự động xác nhận)
   */
  async proposeInferredMemory(
    content: string,
    category: string,
    context: ServerRequestContext,
    confidence: number = 0.7
  ): Promise<MemoryItem> {
    const item: Omit<MemoryItem, 'id'> = {
      userId: context.uid,
      content,
      category,
      status: 'pending',
      source: 'conversation',
      confidence,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    return memoryRepository.create(item as any, context);
  }

  /**
   * Lưu thông tin người dùng trực tiếp dặn dò / xác nhận (Trạng thái: CONFIRMED)
   */
  async saveUserConfirmedMemory(
    content: string,
    category: string,
    context: ServerRequestContext
  ): Promise<MemoryItem> {
    const item: Omit<MemoryItem, 'id'> = {
      userId: context.uid,
      content,
      category,
      status: 'confirmed',
      source: 'user',
      confidence: 1.0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    return memoryRepository.create(item as any, context);
  }

  /**
   * Người dùng xác nhận một ký ức pending
   */
  async confirmMemory(id: string, context: ServerRequestContext): Promise<boolean> {
    return memoryRepository.update(id, { status: 'confirmed', updatedAt: Date.now() }, context);
  }

  /**
   * Người dùng từ chối hoặc xóa ký ức
   */
  async rejectOrDeleteMemory(id: string, context: ServerRequestContext): Promise<boolean> {
    return memoryRepository.delete(id, context);
  }
}

export const memoryManager = new MemoryManager();
