import api from './api';

export interface LocationData {
  id: string;
  name: string;
  address: string | null;
  businessId: string;
  visibility: string;
  maxDeploymentHoursPerDay: number | null;
  maxDeploymentsPerDay: number;
  requireConnectedShifts: boolean;
  weekStartDay: string;
  createdAt: string;
  updatedAt: string;
}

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
  intervals: Array<{ id: string; startTime: string; endTime: string; requiredPersonnel: number; isCritical: boolean }>;
}

export interface LocationRole {
  id: string;
  userId: string;
  locationId: string;
  role: string;
  user: { id: string; email: string; firstName: string; lastName: string };
}

export const locationsApi = {
  list: () => api.get<LocationData[]>('/locations').then((r) => r.data),
  listByBusiness: (businessId: string) =>
    api.get<LocationData[]>(`/locations?businessId=${businessId}`).then((r) => r.data),
  get: (id: string) => api.get<LocationData & { operatingIntervals: OperatingInterval[]; exceptions: LocationException[] }>(`/locations/${id}`).then((r) => r.data),
  create: (data: Partial<LocationData> & { name: string; businessId: string }) =>
    api.post<LocationData>('/locations', data).then((r) => r.data),
  update: (id: string, data: Partial<LocationData>) =>
    api.patch<LocationData>(`/locations/${id}`, data).then((r) => r.data),
  delete: (id: string) => api.delete(`/locations/${id}`),
  addInterval: (locationId: string, data: { dayOfWeek: number; startTime: string; endTime: string; requiredPersonnel?: number; isCritical?: boolean }) =>
    api.post<OperatingInterval>(`/locations/${locationId}/intervals`, data).then((r) => r.data),
  removeInterval: (intervalId: string) =>
    api.delete(`/locations/intervals/${intervalId}`),
  addException: (locationId: string, data: { date: string; isClosed: boolean; note?: string; intervals?: Array<{ startTime: string; endTime: string; requiredPersonnel?: number; isCritical?: boolean }> }) =>
    api.post<LocationException>(`/locations/${locationId}/exceptions`, data).then((r) => r.data),
  removeException: (exceptionId: string) =>
    api.delete(`/locations/exceptions/${exceptionId}`),
  getRoles: (locationId: string) =>
    api.get<LocationRole[]>(`/locations/${locationId}/roles`).then((r) => r.data),
  assignRole: (locationId: string, userId: string, role: string) =>
    api.post<LocationRole>(`/locations/${locationId}/roles`, { userId, role }).then((r) => r.data),
  removeRole: (locationId: string, userId: string, role: string) =>
    api.delete(`/locations/${locationId}/roles/${userId}/${role}`),
};
