import { classRepository } from '../../repositories/classes/classRepository';
import { ContextFact, ServerRequestContext } from '../../../types';

export class ClassProvider {
  async provideFacts(context: ServerRequestContext): Promise<ContextFact[]> {
    const classes = await classRepository.getClassesWithStudents(context);
    if (!classes || classes.length === 0) {
      return [];
    }

    return [
      {
        id: 'fact_classes_summary',
        module: 'class',
        source: 'classes',
        type: 'object',
        value: classes.map((c) => ({
          id: c.id,
          className: c.className,
          centerName: c.centerName,
          activeStudentCount: c.studentCount,
          baseFeePerSession: c.baseFeePerSession,
          ratePerStudent: c.ratePerStudent,
          // Thù lao 1 buổi = baseFeePerSession + sĩ số đang học × ratePerStudent
          feePerSessionNow: (c.baseFeePerSession || 0) + c.studentCount * (c.ratePerStudent || 0),
          weeklySchedule: c.schedulePatterns.map(
            (p) => `${['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][p.dayOfWeek]} ${p.startTime}-${p.endTime}`
          ),
          students: c.activeStudents,
          sessionsThisMonth: c.monthSessions,
        })),
      },
    ];
  }
}

export const classProvider = new ClassProvider();
