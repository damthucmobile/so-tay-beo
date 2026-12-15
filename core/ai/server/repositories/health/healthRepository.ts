import { COLLECTIONS } from '@/core/firebase/db/constants';
import { adminDb } from '@/core/firebase/admin';
import {
  HealthMetricValue,
  HealthCheckupSession,
  MealPlan,
} from '@/features/health/types';
import { ServerRequestContext } from '../../../types';
import { BaseAdminRepository } from '../baseAdminRepository';

export interface HealthMetricRecord extends HealthMetricValue {
  userId: string;
}

export class HealthRepository extends BaseAdminRepository<HealthMetricRecord> {
  constructor() {
    super(COLLECTIONS.HEALTH_METRICS);
  }

  /**
   * Lấy các chỉ số sức khỏe mới nhất của người dùng
   */
  async getLatestMetrics(
    context: ServerRequestContext,
    limitCount: number = 30
  ): Promise<HealthMetricRecord[]> {
    return this.findMany(
      {
        limit: limitCount,
        orderByField: 'measuredAt',
        orderDirection: 'desc',
      },
      context
    );
  }

  /**
   * Lấy đợt khám sức khỏe gần nhất
   */
  async getLatestCheckup(
    context: ServerRequestContext
  ): Promise<HealthCheckupSession | null> {
    if (!adminDb || !context.uid) return null;

    const snap = await adminDb
      .collection(COLLECTIONS.HEALTH_CHECKUPS)
      .where('userId', '==', context.uid)
      .orderBy('checkupDate', 'desc')
      .limit(1)
      .get();

    if (snap.empty) return null;
    const doc = snap.docs[0];
    return { id: doc.id, ...(doc.data() as any) } as HealthCheckupSession;
  }

  /**
   * Lấy kế hoạch thực đơn dinh dưỡng 7 ngày đang hoạt động
   */
  async getActiveMealPlan(
    context: ServerRequestContext
  ): Promise<MealPlan | null> {
    if (!adminDb || !context.uid) return null;

    const snap = await adminDb
      .collection(COLLECTIONS.MEAL_PLANS)
      .where('userId', '==', context.uid)
      .limit(1)
      .get();

    if (snap.empty) return null;
    const doc = snap.docs[0];
    return { id: doc.id, ...(doc.data() as any) } as MealPlan;
  }
}

export const healthRepository = new HealthRepository();
