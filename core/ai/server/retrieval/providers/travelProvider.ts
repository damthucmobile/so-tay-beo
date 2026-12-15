import { travelRepository } from '../../repositories/travel/travelRepository';
import { ContextFact, ServerRequestContext } from '../../../types';
import { Trip } from '@/features/travel/types';

export class TravelProvider {
  async provideFacts(context: ServerRequestContext): Promise<ContextFact[]> {
    const trips = await travelRepository.getActiveTrips(context);
    if (!trips || trips.length === 0) {
      return [];
    }

    const facts: ContextFact[] = [];
    facts.push({
      id: 'fact_travel_active_trips',
      module: 'travel',
      source: 'travel_trips',
      type: 'object',
      value: trips.map((t: Trip) => ({
        id: t.id,
        title: t.title,
        destination: t.destination,
        startDate: t.startDate,
        endDate: t.endDate,
        budget: t.budget,
        spent: t.spent,
        status: t.status,
      })),
    });

    return facts;
  }
}

export const travelProvider = new TravelProvider();
