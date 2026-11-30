export interface EmployeeAvailability {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface EmployeeLocationAssignment {
  id: string;
  locationId: string;
  locationName: string;
  businessName: string;
  maxDeployableHours: number | null;
}

export interface EmployeeBase {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  userId: string | null;
  canSubstitute: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeDetail extends EmployeeBase {
  locationAssignments: EmployeeLocationAssignment[];
  availabilities: EmployeeAvailability[];
}

export interface CreateEmployeeDto {
  firstName: string;
  lastName: string;
  email?: string;
  canSubstitute?: boolean;
  locationIds?: string[];
}

export interface UpdateEmployeeDto {
  firstName?: string;
  lastName?: string;
  email?: string | null;
  canSubstitute?: boolean;
}

export interface CreateEmployeeAvailabilityDto {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}
