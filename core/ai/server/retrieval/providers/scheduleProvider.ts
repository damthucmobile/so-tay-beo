import { format } from 'date-fns';
import { scheduleRepository } from '../../repositories/schedule/scheduleRepository';
import { ContextFact, ServerRequestContext } from '../../../types';
import { Appointment } from '@/features/schedule/types';

export class ScheduleProvider {
  async provideFacts(context: ServerRequestContext): Promise<ContextFact[]> {
    const today = format(new Date(), 'yyyy-MM-dd');
    const appointments = await scheduleRepository.getUpcomingAppointments(today, context);
    if (!appointments || appointments.length === 0) {
      return [];
    }

    return [
      {
        id: 'fact_schedule_upcoming',
        module: 'schedule',
        source: 'appointments',
        type: 'object',
        value: appointments.map((a: Appointment) => ({
          id: a.id,
          title: a.title,
          customerName: a.customerName,
          date: a.date,
          price: a.price,
          durationMinutes: a.durationMinutes,
          location: a.location,
        })),
      },
    ];
  }
}

export const scheduleProvider = new ScheduleProvider();
