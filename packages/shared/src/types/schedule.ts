import { ScheduleSlotStatusType } from '../constants';

// ─── WeekPlan ──────────────────────────────────────────────────

export interface WeekPlanBase {
  id: string;
  locationId: string;
  weekStartDate: string;
  isReleased: boolean;
  releasedAt: string | null;
  releasedById: string | null;
  lastModifiedAt: string | null;
  lastModifiedById: string | null;
  isPubliclyShared: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WeekPlanDetail extends WeekPlanBase {
  location: { id: string; name: string };
  releasedBy: { id: string; firstName: string; lastName: string } | null;
  lastModifiedBy: { id: string; firstName: string; lastName: string } | null;
  slots: ScheduleSlotDetail[];
}

export interface CreateWeekPlanDto {
  locationId: string;
  weekStartDate: string; // ISO date string, e.g. "2026-03-02"
}

export interface UpdateWeekPlanDto {
  isReleased?: boolean;
  isPubliclyShared?: boolean;
}

// ─── ScheduleSlot ──────────────────────────────────────────────

export interface ScheduleSlotBase {
  id: string;
  weekPlanId: string;
  date: string;
  startTime: string;
  endTime: string;
  assignedEmployeeId: string | null;
  status: ScheduleSlotStatusType;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleSlotDetail extends ScheduleSlotBase {
  assignedEmployee: {
    id: string;
    firstName: string;
    lastName: string;
  } | null;
  suggestions: ScheduleSuggestionBase[];
}

export interface AssignSlotDto {
  employeeId: string | null; // null to unassign
}

// ─── ScheduleSuggestion ────────────────────────────────────────

export interface ScheduleSuggestionBase {
  id: string;
  scheduleSlotId: string;
  employeeId: string;
  suggestedBy: 'SYSTEM' | 'EMPLOYEE';
  isApproved: boolean | null;
  createdAt: string;
}

export interface ScheduleSuggestionDetail extends ScheduleSuggestionBase {
  employee: {
    id: string;
    firstName: string;
    lastName: string;
  };
}

export interface CreateSuggestionDto {
  employeeId: string;
  suggestedBy: 'SYSTEM' | 'EMPLOYEE';
}

export interface ApproveSuggestionDto {
  isApproved: boolean;
}

// ─── Auto-assignment result ────────────────────────────────────

export interface AutoAssignResult {
  assigned: number;
  unassigned: number;
  conflicts: number;
  slots: ScheduleSlotDetail[];
}

// ─── Conflict info ─────────────────────────────────────────────

export interface ConflictInfo {
  slotId: string;
  date: string;
  startTime: string;
  endTime: string;
  employeeId: string;
  employeeName: string;
  reason: 'ABSENCE' | 'VACATION' | 'UNAVAILABLE' | 'MAX_HOURS' | 'MAX_DEPLOYMENTS';
  detail: string;
}
