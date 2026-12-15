import { COLLECTIONS } from '@/core/firebase/db/constants';
import { MemoryItem, ServerRequestContext } from '../../types';
import { BaseAdminRepository } from '../repositories/baseAdminRepository';

export class MemoryRepository extends BaseAdminRepository<MemoryItem> {
  constructor() {
    super(COLLECTIONS.AI_MEMORIES);
  }

  /**
   * Lấy các ký ức dài hạn đã được xác nhận của người dùng (status == 'confirmed')
   */
  async getConfirmedMemories(context: ServerRequestContext): Promise<MemoryItem[]> {
    return this.findMany(
      {
        limit: 30,
        orderByField: 'updatedAt',
        orderDirection: 'desc',
      },
      context,
      (q) => q.where('status', '==', 'confirmed')
    );
  }

  /**
   * Lấy các ký ức đang chờ xác nhận (status == 'pending')
   */
  async getPendingMemories(context: ServerRequestContext): Promise<MemoryItem[]> {
    return this.findMany(
      {
        limit: 20,
        orderByField: 'createdAt',
        orderDirection: 'desc',
      },
      context,
      (q) => q.where('status', '==', 'pending')
    );
  }
}

export const memoryRepository = new MemoryRepository();
