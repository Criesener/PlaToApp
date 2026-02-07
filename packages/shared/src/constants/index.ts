export const UserRoles = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  BUSINESS_ADMIN: 'BUSINESS_ADMIN',
  LOCATION_ADMIN: 'LOCATION_ADMIN',
  EMPLOYEE: 'EMPLOYEE',
} as const;

export type UserRole = typeof UserRoles[keyof typeof UserRoles];

export const ScheduleSlotStatus = {
  UNASSIGNED: 'UNASSIGNED',
  ASSIGNED: 'ASSIGNED',
  AUTO_SUGGESTED: 'AUTO_SUGGESTED',
  SELF_SUGGESTED: 'SELF_SUGGESTED',
  CONFLICT: 'CONFLICT',
} as const;

export type ScheduleSlotStatusType = typeof ScheduleSlotStatus[keyof typeof ScheduleSlotStatus];

export const LocationVisibility = {
  PUBLIC: 'PUBLIC',
  INTERNAL: 'INTERNAL',
  PRIVATE: 'PRIVATE',
} as const;

export type LocationVisibilityType = typeof LocationVisibility[keyof typeof LocationVisibility];

export const WeekStartDay = {
  MONDAY: 'MONDAY',
  SUNDAY: 'SUNDAY',
} as const;

export type WeekStartDayType = typeof WeekStartDay[keyof typeof WeekStartDay];
