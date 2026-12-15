import { timetableRepository } from '../../repositories/timetable/timetableRepository';
import { ContextFact, ServerRequestContext } from '../../../types';
import {
  DAYS_OF_WEEK,
  DEFAULT_PERIOD_TIMES,
  TimetableEntry,
} from '@/features/teaching-schedule/types';

/** Bỏ dấu + chữ thường để so khớp tên giáo viên ("Thức" ≈ "thuc", "Đàm Văn Thức" ⊃ "Thức") */
function normalizeName(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/^(thay|co|gv|giao vien)\s+/, '')
    .trim();
}

function periodTime(e: TimetableEntry): string {
  const def = DEFAULT_PERIOD_TIMES[e.session]?.[e.period];
  const start = e.startTime || def?.start;
  const end = e.endTime || def?.end;
  return start && end ? `${start}-${end}` : '';
}

function describeEntry(e: TimetableEntry, withTeacher = false): string {
  const time = periodTime(e);
  return [
    `Tiết ${e.period} ${e.session}${time ? ` (${time})` : ''}`,
    `lớp ${e.className}`,
    `môn ${e.subject}`,
    withTeacher && e.teacher ? `GV ${e.teacher}` : '',
    e.room ? `phòng ${e.room}` : '',
    e.note ? `ghi chú: ${e.note}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export class TeachingProvider {
  async provideFacts(
    context: ServerRequestContext,
    teacherName?: string
  ): Promise<ContextFact[]> {
    const timetable = await timetableRepository.getActiveTimetable(context);
    if (!timetable || !timetable.entries || timetable.entries.length === 0) {
      return [
        {
          id: 'fact_teaching_empty',
          module: 'teaching',
          source: 'school_timetables',
          type: 'string',
          value: 'Chưa có dữ liệu Thời khóa biểu nhà trường trên hệ thống.',
          metadata: { hasTimetable: false },
        },
      ];
    }

    const entries = timetable.entries as TimetableEntry[];
    const allTeachers = Array.from(
      new Set(entries.map((e) => e.teacher).filter(Boolean))
    ).sort();
    const allClasses = Array.from(
      new Set(entries.map((e) => e.className).filter(Boolean))
    ).sort();

    // Xác định giáo viên của người dùng: khớp chính xác (không dấu), rồi khớp một phần
    const target = normalizeName(teacherName || '');
    let matchedTeacher: string | null = null;
    if (target) {
      matchedTeacher =
        allTeachers.find((t) => normalizeName(t) === target) ||
        allTeachers.find((t) => {
          const n = normalizeName(t);
          return n.includes(target) || target.includes(n);
        }) ||
        // Khớp theo tên gọi (từ cuối): "Đàm Văn Thức" ↔ "Thức"
        allTeachers.find(
          (t) => normalizeName(t).split(' ').pop() === target.split(' ').pop()
        ) ||
        null;
    }

    const facts: ContextFact[] = [];

    facts.push({
      id: 'fact_teaching_school',
      module: 'teaching',
      source: 'school_timetables',
      type: 'object',
      value: {
        schoolName: timetable.schoolName,
        title: timetable.title,
        teachers: allTeachers,
        classes: allClasses,
        periodTimes: DEFAULT_PERIOD_TIMES,
      },
    });

    if (!matchedTeacher) {
      facts.push({
        id: 'fact_teaching_teacher_unknown',
        module: 'teaching',
        source: 'school_timetables',
        type: 'string',
        value: teacherName
          ? `Không tìm thấy giáo viên "${teacherName}" trong TKB. Nếu câu hỏi cần lịch dạy cá nhân, hãy đối chiếu tên với danh sách giáo viên ở trên; nếu có đúng một tên gần giống thì dùng tên đó, nếu không thì hỏi người dùng chọn tên trong danh sách và đề xuất action SET_MY_TEACHER.`
          : 'Người dùng chưa chọn "giáo viên của tôi". Nếu câu hỏi cần lịch dạy cá nhân, hỏi người dùng chọn tên trong danh sách giáo viên ở trên và đề xuất action SET_MY_TEACHER.',
      });
    } else {
      const teacherEntries = entries.filter((e) => e.teacher === matchedTeacher);
      const dailyBreakdown = DAYS_OF_WEEK.map(({ id, label }) => {
        const dayEntries = teacherEntries
          .filter((e) => e.dayOfWeek === id)
          .sort((a, b) =>
            a.session === b.session ? a.period - b.period : a.session === 'Sáng' ? -1 : 1
          );
        return {
          day: label,
          count: dayEntries.length,
          morning: dayEntries.filter((e) => e.session === 'Sáng').length,
          afternoon: dayEntries.filter((e) => e.session === 'Chiều').length,
          periods: dayEntries.map((e) => describeEntry(e)),
        };
      });

      facts.push({
        id: 'fact_teaching_my_schedule',
        module: 'teaching',
        source: 'school_timetables',
        type: 'object',
        value: {
          teacherName: matchedTeacher,
          totalPeriodsPerWeek: teacherEntries.length,
          freeDays: dailyBreakdown.filter((d) => d.count === 0).map((d) => d.day),
          dailyBreakdown,
        },
        metadata: { totalPeriods: teacherEntries.length },
      });
    }

    // TKB toàn trường dạng gọn: để trả lời về lớp khác, giáo viên khác, đổi/dạy thay
    const byDay = DAYS_OF_WEEK.map(({ id, label }) => {
      const dayEntries = entries
        .filter((e) => e.dayOfWeek === id)
        .sort((a, b) =>
          a.session === b.session ? a.period - b.period : a.session === 'Sáng' ? -1 : 1
        );
      return `${label}: ${dayEntries
        .map((e) => `[${e.session} T${e.period}] ${e.className}-${e.subject}-${e.teacher}`)
        .join('; ')}`;
    }).join('\n');

    facts.push({
      id: 'fact_teaching_full_timetable',
      module: 'teaching',
      source: 'school_timetables',
      type: 'string',
      value: `TKB toàn trường (định dạng [buổi tiết] lớp-môn-giáo viên):\n${byDay}`,
    });

    return facts;
  }
}

export const teachingProvider = new TeachingProvider();
