import { LocationVisibilityType, WeekStartDayType } from '../constants';

export interface OperatingInterval {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  requiredPersonnel: number;
  isCritical: boolean;
}

export interface LocationException {
  id: string;
  date: string;
  isClosed: boolean;
  note: string | null;
  intervals: Array<{
    id: string;
    startTime: string;
    endTime: string;
    requiredPersonnel: number;
    isCritical: boolean;
  }>;
}

export interface LocationBase {
  id: string;
  name: string;
  address: string | null;
  businessId: string;
  visibility: LocationVisibilityType;
  maxDeploymentHoursPerDay: number | null;
  maxDeploymentsPerDay: number;
  weekStartDay: WeekStartDayType;
  createdAt: string;
  updatedAt: string;
}

export interface LocationDetail extends LocationBase {
  operatingIntervals: OperatingInterval[];
  exceptions: LocationException[];
}

export interface CreateLocationDto {
  name: string;
  address?: string;
  businessId: string;
  visibility?: LocationVisibilityType;
  maxDeploymentHoursPerDay?: number;
  maxDeploymentsPerDay?: number;
  weekStartDay?: WeekStartDayType;
}

export interface UpdateLocationDto {
  name?: string;
  address?: string;
  visibility?: LocationVisibilityType;
  maxDeploymentHoursPerDay?: number | null;
  maxDeploymentsPerDay?: number;
  weekStartDay?: WeekStartDayType;
}

export interface CreateOperatingIntervalDto {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  requiredPersonnel?: number;
  isCritical?: boolean;
}

export interface CreateLocationExceptionDto {
  date: string;
  isClosed: boolean;
  note?: string;
  intervals?: Array<{
    startTime: string;
    endTime: string;
    requiredPersonnel?: number;
    isCritical?: boolean;
  }>;
}
