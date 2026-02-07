import api from './api';

export interface InternalSlot {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  assignedEmployee: {
    id: string;
    firstName: string;
    lastName: string;
  } | null;
}

export interface InternalSchedule {
  locationId: string;
  locationName: string;
  weekStartDate: string;
  weekPlanId: string;
  isReleased: boolean;
  slots: InternalSlot[];
}

export interface ReleasedWeek {
  id: string;
  weekStartDate: string;
  isReleased: boolean;
  releasedAt: string | null;
}

export async function getInternalSchedule(
  locationId: string,
  weekStartDate?: string,
): Promise<InternalSchedule> {
  const params = weekStartDate ? { weekStartDate } : {};
  const res = await api.get<InternalSchedule>(
    `/scheduling/internal/${locationId}`,
    { params },
  );
  return res.data;
}

export async function listReleasedWeeks(
  locationId: string,
): Promise<ReleasedWeek[]> {
  const res = await api.get<ReleasedWeek[]>(
    `/scheduling/internal/${locationId}/weeks`,
  );
  return res.data;
}
