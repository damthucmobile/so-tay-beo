import { COLLECTIONS } from '@/core/firebase/db/constants';
import { adminDb } from '@/core/firebase/admin';
import {
  ClassEntity,
  ClassStudentEntity,
  SchedulePatternEntity,
  ClassSessionEntity,
} from '@/features/class/types';
import { ServerRequestContext } from '../../../types';
import { BaseAdminRepository } from '../baseAdminRepository';

export interface ClassRecord extends ClassEntity {
  userId: string;
}

export interface ClassWithStudentCount extends ClassRecord {
  studentCount: number;
  activeStudents: Array<{ fullName: string; phoneNumber?: string; parentName?: string }>;
  schedulePatterns: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
  monthSessions: Array<{ date: string; status: string; startTime?: string; lessonTopic?: string }>;
}

export class ClassRepository extends BaseAdminRepository<ClassRecord> {
  constructor() {
    super(COLLECTIONS.CLASSES);
  }

  /**
   * Lấy danh sách lớp học kèm theo sĩ số học sinh
   */
  async getClassesWithStudents(
    context: ServerRequestContext
  ): Promise<ClassWithStudentCount[]> {
    const classes = await this.findMany(
      { limit: 50, orderByField: 'className', orderDirection: 'asc' },
      context
    );

    if (!adminDb || classes.length === 0) return [];

    const uid = context.uid;
    const monthPrefix = new Date().toISOString().slice(0, 7); // YYYY-MM
    const [studentsSnap, patternsSnap, sessionsSnap] = await Promise.all([
      adminDb.collection(COLLECTIONS.CLASS_STUDENTS).where('userId', '==', uid).limit(1000).get(),
      adminDb.collection(COLLECTIONS.SCHEDULE_PATTERNS).where('userId', '==', uid).limit(500).get(),
      // Chỉ lọc theo userId (không cần index composite), lọc tháng trong bộ nhớ
      adminDb.collection(COLLECTIONS.CLASS_SESSIONS).where('userId', '==', uid).limit(2000).get(),
    ]);

    const today = new Date().toISOString().slice(0, 10);
    const students: Record<string, ClassWithStudentCount['activeStudents']> = {};
    studentsSnap.forEach((doc) => {
      const d = doc.data() as ClassStudentEntity;
      const active =
        d.status !== 'DROPPED' || (!!d.droppedDate && d.droppedDate > today);
      if (d.classId && active) {
        (students[d.classId] ||= []).push({
          fullName: d.fullName,
          phoneNumber: d.phoneNumber || undefined,
          parentName: d.parentName || undefined,
        });
      }
    });

    const patterns: Record<string, ClassWithStudentCount['schedulePatterns']> = {};
    patternsSnap.forEach((doc) => {
      const d = doc.data() as SchedulePatternEntity;
      if (d.classId) {
        (patterns[d.classId] ||= []).push({
          dayOfWeek: d.dayOfWeek,
          startTime: d.startTime,
          endTime: d.endTime,
        });
      }
    });

    const sessions: Record<string, ClassWithStudentCount['monthSessions']> = {};
    sessionsSnap.forEach((doc) => {
      const d = doc.data() as ClassSessionEntity;
      if (d.classId && (d.sessionDate || '').startsWith(monthPrefix)) {
        (sessions[d.classId] ||= []).push({
          date: d.sessionDate,
          status: d.status,
          startTime: d.startTime,
          lessonTopic: d.lessonTopic || undefined,
        });
      }
    });

    return classes.map((c) => ({
      ...c,
      studentCount: (students[c.id] || []).length,
      activeStudents: students[c.id] || [],
      schedulePatterns: patterns[c.id] || [],
      monthSessions: (sessions[c.id] || []).sort((a, b) => a.date.localeCompare(b.date)),
    }));
  }
}

export const classRepository = new ClassRepository();
