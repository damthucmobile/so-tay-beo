import { adminDb } from '@/core/firebase/admin';
import { cleanUndefinedFields } from '@/core/firebase';
import { ServerRequestContext } from '../../types';
import { IRepositoryAccessPolicy, StandardUserIdPolicy } from './accessPolicy';

export interface RepositoryQueryOptions {
  limit?: number;
  offset?: number;
  orderByField?: string;
  orderDirection?: 'asc' | 'desc';
}

export abstract class BaseAdminRepository<T extends { id?: string; userId?: string }> {
  protected collectionName: string;
  protected accessPolicy: IRepositoryAccessPolicy<T>;

  constructor(
    collectionName: string,
    accessPolicy: IRepositoryAccessPolicy<T> = new StandardUserIdPolicy<T>()
  ) {
    this.collectionName = collectionName;
    this.accessPolicy = accessPolicy;
  }

  protected getCollection(): FirebaseFirestore.CollectionReference {
    if (!adminDb) {
      throw new Error(
        `[BaseAdminRepository] Firebase Admin Firestore chưa được khởi tạo. Kiểm tra Service Account.`
      );
    }
    return adminDb.collection(this.collectionName);
  }

  async findById(id: string, context: ServerRequestContext): Promise<T | null> {
    if (!id || !context.uid) return null;

    const docSnap = await this.getCollection().doc(id).get();
    if (!docSnap.exists) return null;

    const data = { id: docSnap.id, ...(docSnap.data() as any) } as T;
    const canRead = await this.accessPolicy.canRead(data, context);
    if (!canRead) {
      console.warn(
        `[BaseAdminRepository] Quyền đọc bị từ chối cho tài liệu ${this.collectionName}/${id} bởi UID ${context.uid}`
      );
      return null;
    }

    return data;
  }

  async findMany(
    options: RepositoryQueryOptions = {},
    context: ServerRequestContext,
    customQueryModifier?: (query: FirebaseFirestore.Query) => FirebaseFirestore.Query
  ): Promise<T[]> {
    if (!context.uid) return [];

    let q: FirebaseFirestore.Query = this.getCollection();
    // Bắt buộc áp dụng Access Policy để cô lập dữ liệu theo UID
    q = this.accessPolicy.buildUserQuery(q, context);

    if (customQueryModifier) {
      q = customQueryModifier(q);
    }

    if (options.orderByField) {
      q = q.orderBy(options.orderByField, options.orderDirection || 'desc');
    }

    // Luôn áp dụng giới hạn document tối đa 100 bản ghi
    const limit = Math.min(Math.max(options.limit || 50, 1), 100);
    q = q.limit(limit);

    if (options.offset && options.offset > 0) {
      q = q.offset(options.offset);
    }

    let snapshot: FirebaseFirestore.QuerySnapshot;
    try {
      snapshot = await q.get();
    } catch (err: any) {
      const errMsg = err?.message || '';
      if (err?.code === 9 || errMsg.includes('requires an index')) {
        console.warn(
          `[BaseAdminRepository] Firestore index đang khởi tạo hoặc thiếu index cho collection '${this.collectionName}'. Tự động fallback truy vấn và sắp xếp in-memory.`
        );
        let fallbackQ: FirebaseFirestore.Query = this.getCollection();
        fallbackQ = this.accessPolicy.buildUserQuery(fallbackQ, context);
        try {
          if (customQueryModifier) {
            fallbackQ = customQueryModifier(fallbackQ);
          }
          snapshot = await fallbackQ.limit(limit).get();
        } catch {
          // Nếu cả modifier (range filter) cũng gây lỗi index, lấy danh sách gốc theo UID
          fallbackQ = this.getCollection();
          fallbackQ = this.accessPolicy.buildUserQuery(fallbackQ, context);
          snapshot = await fallbackQ.limit(limit).get();
        }
      } else {
        throw err;
      }
    }

    const results: T[] = [];
    for (const doc of snapshot.docs) {
      const item = { id: doc.id, ...(doc.data() as any) } as T;
      results.push(item);
    }

    // Đảm bảo thứ tự sắp xếp chuẩn xác kể cả khi fallback in-memory
    if (options.orderByField && results.length > 1) {
      const field = options.orderByField as keyof T;
      const isAsc = options.orderDirection === 'asc';
      results.sort((a, b) => {
        const valA = (a as any)[field];
        const valB = (b as any)[field];
        if (valA === valB) return 0;
        if (valA == null) return 1;
        if (valB == null) return -1;
        return isAsc ? (valA > valB ? 1 : -1) : (valA < valB ? 1 : -1);
      });
    }

    return results;
  }

  async create(
    data: Omit<T, 'id'>,
    context: ServerRequestContext,
    customId?: string
  ): Promise<T> {
    const canWrite = await this.accessPolicy.canWrite(context);
    if (!canWrite) {
      throw new Error(`[BaseAdminRepository] Quyền ghi bị từ chối cho UID: ${context.uid}`);
    }

    const docRef = customId
      ? this.getCollection().doc(customId)
      : this.getCollection().doc();

    const entity = cleanUndefinedFields({
      ...data,
      id: docRef.id,
      userId: context.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }) as unknown as T;

    await docRef.set(entity, { merge: true });
    return entity;
  }

  async update(
    id: string,
    updates: Partial<T>,
    context: ServerRequestContext
  ): Promise<boolean> {
    const existing = await this.findById(id, context);
    if (!existing) {
      return false;
    }

    const canWrite = await this.accessPolicy.canWrite(context);
    if (!canWrite) {
      return false;
    }

    const cleanedUpdates = cleanUndefinedFields({
      ...updates,
      updatedAt: new Date().toISOString(),
    });

    await this.getCollection().doc(id).set(cleanedUpdates, { merge: true });
    return true;
  }

  async delete(id: string, context: ServerRequestContext): Promise<boolean> {
    const existing = await this.findById(id, context);
    if (!existing) {
      return false;
    }

    const canWrite = await this.accessPolicy.canWrite(context);
    if (!canWrite) {
      return false;
    }

    await this.getCollection().doc(id).delete();
    return true;
  }
}
