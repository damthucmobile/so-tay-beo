import { COLLECTIONS } from '@/core/firebase/db/constants';
import { SchoolTimetable, TimetableEntry } from '@/features/teaching-schedule/types';
import { ServerRequestContext } from '../../../types';
import { BaseAdminRepository } from '../baseAdminRepository';

export class TimetableRepository extends BaseAdminRepository<SchoolTimetable> {
  constructor() {
    super(COLLECTIONS.SCHOOL_TIMETABLES);
  }

  /**
   * Lấy thời khóa biểu đang hoạt động hoặc mới nhất của người dùng
   */
  async getActiveTimetable(context: ServerRequestContext): Promise<SchoolTimetable | null> {
    const list = await this.findMany(
      {
        limit: 1,
        orderByField: 'updatedAt',
        orderDirection: 'desc',
      },
      context
    );

    return list[0] || null;
  }

  /**
   * Lọc danh sách tiết dạy của một giáo viên cụ thể trong TKB đang hoạt động
   */
  async findEntriesByTeacher(
    teacherName: string,
    context: ServerRequestContext
  ): Promise<TimetableEntry[]> {
    const timetable = await this.getActiveTimetable(context);
    if (!timetable || !timetable.entries) return [];

    const target = teacherName.toLowerCase().trim();
    return timetable.entries.filter((entry) => {
      if (!entry.teacher) return false;
      const t = entry.teacher.toLowerCase().trim();
      return t === target || t.includes(target) || target.includes(t);
    });
  }
}

export const timetableRepository = new TimetableRepository();
