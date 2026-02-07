import api from './api';

export interface AbsenceType {
  id: string;
  locationId: string;
  name: string;
  color: string;
  isDefault: boolean;
}

export interface Absence {
  id: string;
  employeeId: string;
  absenceTypeId: string;
  startDate: string;
  startTime: string | null;
  endDate: string;
  endTime: string | null;
  isHalfDay: boolean;
  note: string | null;
  absenceType?: { id: string; name: string; color: string };
  employee?: { id: string; firstName: string; lastName: string };
}

export interface Vacation {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  isHalfDayStart: boolean;
  isHalfDayEnd: boolean;
  note: string | null;
  employee?: { id: string; firstName: string; lastName: string };
}

export const absencesApi = {
  // Absence Types (scoped to location)
  getTypes: (locationId: string) =>
    api.get<AbsenceType[]>(`/locations/${locationId}/absence-types`).then((r) => r.data),
  createType: (locationId: string, data: { name: string; color?: string; isDefault?: boolean }) =>
    api.post<AbsenceType>(`/locations/${locationId}/absence-types`, data).then((r) => r.data),
  updateType: (locationId: string, typeId: string, data: { name?: string; color?: string; isDefault?: boolean }) =>
    api.patch<AbsenceType>(`/locations/${locationId}/absence-types/${typeId}`, data).then((r) => r.data),
  deleteType: (locationId: string, typeId: string) =>
    api.delete(`/locations/${locationId}/absence-types/${typeId}`),

  // Absences
  listByEmployee: (employeeId: string) =>
    api.get<Absence[]>('/absences', { params: { employeeId } }).then((r) => r.data),
  listByLocation: (locationId: string) =>
    api.get<Absence[]>('/absences', { params: { locationId } }).then((r) => r.data),
  create: (data: {
    employeeId: string;
    absenceTypeId: string;
    startDate: string;
    startTime?: string;
    endDate: string;
    endTime?: string;
    isHalfDay?: boolean;
    note?: string;
  }) => api.post<Absence>('/absences', data).then((r) => r.data),
  update: (id: string, data: Partial<Omit<Absence, 'id' | 'employeeId' | 'absenceType' | 'employee'>>) =>
    api.patch<Absence>(`/absences/${id}`, data).then((r) => r.data),
  delete: (id: string) => api.delete(`/absences/${id}`),

  // Vacations
  listVacationsByEmployee: (employeeId: string) =>
    api.get<Vacation[]>('/vacations', { params: { employeeId } }).then((r) => r.data),
  createVacation: (data: {
    employeeId: string;
    startDate: string;
    endDate: string;
    isHalfDayStart?: boolean;
    isHalfDayEnd?: boolean;
    note?: string;
  }) => api.post<Vacation>('/vacations', data).then((r) => r.data),
  updateVacation: (id: string, data: Partial<Omit<Vacation, 'id' | 'employeeId' | 'employee'>>) =>
    api.patch<Vacation>(`/vacations/${id}`, data).then((r) => r.data),
  deleteVacation: (id: string) => api.delete(`/vacations/${id}`),
};
