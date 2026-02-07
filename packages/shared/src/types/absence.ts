export interface AbsenceType {
  id: string;
  locationId: string;
  name: string;
  color: string;
  isDefault: boolean;
}

export interface CreateAbsenceTypeDto {
  name: string;
  color?: string;
  isDefault?: boolean;
}

export interface UpdateAbsenceTypeDto {
  name?: string;
  color?: string;
  isDefault?: boolean;
}

export interface AbsenceBase {
  id: string;
  employeeId: string;
  absenceTypeId: string;
  startDate: string;
  startTime: string | null;
  endDate: string;
  endTime: string | null;
  isHalfDay: boolean;
  note: string | null;
}

export interface AbsenceDetail extends AbsenceBase {
  employeeName: string;
  absenceTypeName: string;
  absenceTypeColor: string;
}

export interface CreateAbsenceDto {
  employeeId: string;
  absenceTypeId: string;
  startDate: string;
  startTime?: string;
  endDate: string;
  endTime?: string;
  isHalfDay?: boolean;
  note?: string;
}

export interface UpdateAbsenceDto {
  absenceTypeId?: string;
  startDate?: string;
  startTime?: string | null;
  endDate?: string;
  endTime?: string | null;
  isHalfDay?: boolean;
  note?: string | null;
}

export interface VacationBase {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  isHalfDayStart: boolean;
  isHalfDayEnd: boolean;
  note: string | null;
}

export interface VacationDetail extends VacationBase {
  employeeName: string;
}

export interface CreateVacationDto {
  employeeId: string;
  startDate: string;
  endDate: string;
  isHalfDayStart?: boolean;
  isHalfDayEnd?: boolean;
  note?: string;
}

export interface UpdateVacationDto {
  startDate?: string;
  endDate?: string;
  isHalfDayStart?: boolean;
  isHalfDayEnd?: boolean;
  note?: string | null;
}
