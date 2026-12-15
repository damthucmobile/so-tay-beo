import { COLLECTIONS } from '@/core/firebase/db/constants';
import { Appointment, Customer } from '@/features/schedule/types';
import { ServerRequestContext } from '../../../types';
import { BaseAdminRepository } from '../baseAdminRepository';

export interface AppointmentRecord extends Appointment {
  userId: string;
}

export class ScheduleRepository extends BaseAdminRepository<AppointmentRecord> {
  constructor() {
    super(COLLECTIONS.APPOINTMENTS);
  }

  /**
   * Lấy danh sách lịch hẹn từ một ngày trở đi
   */
  async getUpcomingAppointments(
    fromDate: string,
    context: ServerRequestContext
  ): Promise<AppointmentRecord[]> {
    return this.findMany(
      {
        limit: 30,
        orderByField: 'date',
        orderDirection: 'asc',
      },
      context,
      (q) => q.where('date', '>=', fromDate)
    );
  }
}

export const scheduleRepository = new ScheduleRepository();
