import { COLLECTIONS } from '@/core/firebase/db/constants';
import { Trip } from '@/features/travel/types';
import { ServerRequestContext } from '../../../types';
import { BaseAdminRepository } from '../baseAdminRepository';

export interface TripRecord extends Trip {
  userId: string;
}

export class TravelRepository extends BaseAdminRepository<TripRecord> {
  constructor() {
    super(COLLECTIONS.TRAVEL_TRIPS);
  }

  /**
   * Lấy các chuyến đi đang lên kế hoạch hoặc đang diễn ra
   */
  async getActiveTrips(context: ServerRequestContext): Promise<TripRecord[]> {
    return this.findMany(
      {
        limit: 10,
        orderByField: 'startDate',
        orderDirection: 'asc',
      },
      context
    );
  }
}

export const travelRepository = new TravelRepository();
