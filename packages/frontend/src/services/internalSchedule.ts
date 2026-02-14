import api from './api';

export interface InternalSuggestion {
  id: string;
  employeeId: string;
  suggestedBy: 'SYSTEM' | 'EMPLOYEE';
  isApproved: boolean | null;
  employee: { id: string; firstName: string; lastName: string };
}

export interface InternalSlot {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  needsSubstitute: boolean;
  assignedEmployee: {
    id: string;
    firstName: string;
    lastName: string;
  } | null;
  suggestions: InternalSuggestion[];
}

export interface InternalSchedule {
  locationId: string;
  locationName: string;
  weekStartDate: string;
  weekPlanId: string;
  isReleased: boolean;
  currentEmployeeId: string | null;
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
