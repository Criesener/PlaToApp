import api from './api';

export interface WeekPlanSlot {
  id: string;
  weekPlanId: string;
  date: string;
  startTime: string;
  endTime: string;
  assignedEmployeeId: string | null;
  status: 'UNASSIGNED' | 'ASSIGNED' | 'AUTO_SUGGESTED' | 'SELF_SUGGESTED' | 'CONFLICT';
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
}

export interface AutoAssignResult {
  assigned: number;
  unassigned: number;
  conflicts: number;
  slots: WeekPlanSlot[];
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

  // Auto-Assignment
  autoAssign: (weekPlanId: string) =>
    api.post<AutoAssignResult>(`/scheduling/week-plans/${weekPlanId}/auto-assign`).then((r) => r.data),

  // Conflict Detection
  detectConflicts: (weekPlanId: string) =>
    api.get<ConflictInfo[]>(`/scheduling/week-plans/${weekPlanId}/conflicts`).then((r) => r.data),

  // Suggestions
  suggestSelf: (slotId: string) =>
    api.post(`/scheduling/slots/${slotId}/suggest`).then((r) => r.data),
  approveSuggestion: (suggestionId: string, isApproved: boolean) =>
    api.patch(`/scheduling/suggestions/${suggestionId}/approve`, { isApproved }).then((r) => r.data),
  getSuggestions: (weekPlanId: string) =>
    api.get<Suggestion[]>(`/scheduling/week-plans/${weekPlanId}/suggestions`).then((r) => r.data),
};
