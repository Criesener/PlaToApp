import axios from 'axios';

const publicApi = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

export interface PublicLocation {
  id: string;
  name: string;
  address: string | null;
  weekStartDay: string;
}

export interface PublicSlot {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  isStaffed: boolean;
  status: 'STAFFED' | 'UNSTAFFED';
}

export interface PublicSchedule {
  locationId: string;
  locationName: string;
  weekStartDate: string;
  weekPlanId: string;
  slots: PublicSlot[];
}

export async function listPublicLocations(): Promise<PublicLocation[]> {
  const res = await publicApi.get<PublicLocation[]>(
    '/public/schedule/locations',
  );
  return res.data;
}

export async function getPublicSchedule(
  locationId: string,
  weekStartDate?: string,
): Promise<PublicSchedule> {
  const params = weekStartDate ? { weekStartDate } : {};
  const res = await publicApi.get<PublicSchedule>(
    `/public/schedule/locations/${locationId}`,
    { params },
  );
  return res.data;
}
