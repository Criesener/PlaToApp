import api from './api';

export interface WeekPlanSlot {
  id: string;
  weekPlanId: string;
  date: string;
  startTime: string;
  endTime: string;
  assignedEmployeeId: string | null;
  status: 'UNASSIGNED' | 'ASSIGNED' | 'AUTO_SUGGESTED' | 'SELF_SUGGESTED' | 'CONFLICT';
  needsSubstitute: boolean;
  conflictAcknowledged: boolean;
  assignedEmployee: { id: string; firstName: string; lastName: string } | null;
  suggestions: Suggestion[];
  createdAt: string;
  updatedAt: string;
}

export interface WeekPlan {
  id: string;
  locationId: string;
  weekStartDate: string;
  isReleased: boolean;
  releasedAt: string | null;
  releasedById: string | null;
  lastModifiedAt: string | null;
  lastModifiedById: string | null;
  isPubliclyShared: boolean;
  location: { id: string; name: string };
  releasedBy: { id: string; firstName: string; lastName: string } | null;
  lastModifiedBy: { id: string; firstName: string; lastName: string } | null;
  slots: WeekPlanSlot[];
  createdAt: string;
  updatedAt: string;
}

export interface Suggestion {
  id: string;
  scheduleSlotId: string;
  employeeId: string;
  suggestedBy: 'SYSTEM' | 'EMPLOYEE';
  isApproved: boolean | null;
  createdAt: string;
  employee: { id: string; firstName: string; lastName: string };
}

export interface ConflictInfo {
  slotId: string;
  date: string;
  startTime: string;
  endTime: string;
  employeeId: string;
  employeeName: string;
  reason: string;
  detail: string;
  absenceTypeName?: string;
  absenceTime?: string;
  absenceNote?: string;
  vacationStart?: string;
  vacationEnd?: string;
  count?: number;
  max?: number;
  totalHours?: number;
  maxHours?: number;
}

export interface AutoAssignResult {
  assigned: number;
  unassigned: number;
  conflicts: number;
  slots: WeekPlanSlot[];
}

export interface WeekPlanActivityEntry {
  id: string;
  action: string;
  user: { firstName: string; lastName: string } | null;
  details: Record<string, any> | null;
  createdAt: string;
}

export const schedulingApi = {
  // Week Plans
  listByLocation: (locationId: string) =>
    api.get<WeekPlan[]>(`/scheduling/week-plans?locationId=${locationId}`).then((r) => r.data),
  get: (id: string) =>
    api.get<WeekPlan>(`/scheduling/week-plans/${id}`).then((r) => r.data),
  create: (data: { locationId: string; weekStartDate: string }) =>
    api.post<WeekPlan>('/scheduling/week-plans', data).then((r) => r.data),
  update: (id: string, data: { isReleased?: boolean; isPubliclyShared?: boolean }) =>
    api.patch<WeekPlan>(`/scheduling/week-plans/${id}`, data).then((r) => r.data),
  delete: (id: string) => api.delete(`/scheduling/week-plans/${id}`),
  regenerate: (id: string) =>
    api.post<WeekPlan>(`/scheduling/week-plans/${id}/regenerate`).then((r) => r.data),

  // Slot Assignment
  assignSlot: (slotId: string, employeeId: string | null) =>
    api.patch<WeekPlanSlot>(`/scheduling/slots/${slotId}/assign`, { employeeId }).then((r) => r.data),

  // Bulk approve day
  approveDay: (weekPlanId: string, date: string) =>
    api.post<{ approved: number }>(`/scheduling/week-plans/${weekPlanId}/approve-day`, { date }).then((r) => r.data),

  // Auto-Assignment
  autoAssign: (weekPlanId: string) =>
    api.post<AutoAssignResult>(`/scheduling/week-plans/${weekPlanId}/auto-assign`).then((r) => r.data),

  // Conflict Detection
  detectConflicts: (weekPlanId: string) =>
    api.get<ConflictInfo[]>(`/scheduling/week-plans/${weekPlanId}/conflicts`).then((r) => r.data),

  // Suggestions
  suggestSelf: (slotId: string) =>
    api.post(`/scheduling/slots/${slotId}/suggest`).then((r) => r.data),
  requestSubstitute: (slotId: string) =>
    api.post<{ needsSubstitute: boolean }>(`/scheduling/slots/${slotId}/request-substitute`).then((r) => r.data),
  approveSuggestion: (suggestionId: string, isApproved: boolean) =>
    api.patch(`/scheduling/suggestions/${suggestionId}/approve`, { isApproved }).then((r) => r.data),
  getSuggestions: (weekPlanId: string) =>
    api.get<Suggestion[]>(`/scheduling/week-plans/${weekPlanId}/suggestions`).then((r) => r.data),

  // Conflict acknowledgement
  acknowledgeConflict: (slotId: string, acknowledge = true) =>
    api.patch<{ conflictAcknowledged: boolean }>(`/scheduling/slots/${slotId}/acknowledge-conflict`, { acknowledge }).then((r) => r.data),

  // Activity log
  getWeekPlanActivities: (weekPlanId: string) =>
    api.get<WeekPlanActivityEntry[]>(`/scheduling/week-plans/${weekPlanId}/activities`).then((r) => r.data),

  // Conflict check
  checkAbsenceConflicts: (data: {
    employeeId: string;
    startDate: string;
    endDate: string;
    startTime?: string;
    endTime?: string;
  }) =>
    api.post<{
      slotId: string;
      date: string;
      startTime: string;
      endTime: string;
      locationName: string;
      weekPlanId: string;
    }[]>('/scheduling/check-absence-conflicts', data).then((r) => r.data),

  // Self-service absence
  getAbsenceTypes: (locationId: string) =>
    api.get<{ id: string; name: string; color: string; isDefault: boolean }[]>(
      `/scheduling/absence-types/${locationId}`,
    ).then((r) => r.data),
  createSelfAbsence: (data: {
    absenceTypeId: string;
    startDate: string;
    endDate: string;
    startTime?: string;
    endTime?: string;
    note?: string;
  }) => api.post(`/scheduling/self-absence`, data).then((r) => r.data),
  updateSelfAbsence: (id: string, data: {
    absenceTypeId?: string;
    startDate?: string;
    endDate?: string;
    startTime?: string;
    endTime?: string;
    note?: string;
  }) => api.patch(`/scheduling/self-absence/${id}`, data).then((r) => r.data),
  deleteSelfAbsence: (id: string) =>
    api.delete(`/scheduling/self-absence/${id}`),

  // Self-service my data
  getMyEmployee: () =>
    api.get<{
      id: string;
      firstName: string;
      lastName: string;
      locationAssignments: { location: { id: string; name: string } }[];
    }>('/scheduling/my-employee').then((r) => r.data),
  getMyAbsences: () =>
    api.get<{
      id: string;
      employeeId: string;
      absenceTypeId: string;
      startDate: string;
      endDate: string;
      startTime: string | null;
      endTime: string | null;
      note: string | null;
      absenceType: { id: string; name: string; color: string };
    }[]>('/scheduling/my-absences').then((r) => r.data),
  getMyVacations: () =>
    api.get<{
      id: string;
      employeeId: string;
      startDate: string;
      endDate: string;
      isHalfDayStart: boolean;
      isHalfDayEnd: boolean;
      note: string | null;
    }[]>('/scheduling/my-vacations').then((r) => r.data),
  createSelfVacation: (data: {
    startDate: string;
    endDate: string;
    isHalfDayStart?: boolean;
    isHalfDayEnd?: boolean;
    note?: string;
  }) => api.post(`/scheduling/self-vacation`, data).then((r) => r.data),
  updateSelfVacation: (id: string, data: {
    startDate?: string;
    endDate?: string;
    isHalfDayStart?: boolean;
    isHalfDayEnd?: boolean;
    note?: string;
  }) => api.patch(`/scheduling/self-vacation/${id}`, data).then((r) => r.data),
  deleteSelfVacation: (id: string) =>
    api.delete(`/scheduling/self-vacation/${id}`),
};
