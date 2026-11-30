import api from './api';

export interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  userId: string | null;
  maxDeployableHours: number | null; // Per-location value (set when fetched via locationId filter)
  canSubstitute: boolean;
  createdAt: string;
  updatedAt: string;
  locationAssignments: Array<{
    id: string;
    locationId: string;
    maxDeployableHours: number | null;
    location: { id: string; name: string; business: { name: string } };
  }>;
  availabilities?: EmployeeAvailability[];
  user?: { id: string; email: string; firstName: string; lastName: string } | null;
}

export interface EmployeeAvailability {
  id: string;
  employeeId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export const employeesApi = {
  list: (locationId?: string) =>
    api.get<Employee[]>('/employees', { params: locationId ? { locationId } : {} }).then((r) => r.data),
  get: (id: string) => api.get<Employee>(`/employees/${id}`).then((r) => r.data),
  create: (data: {
    firstName: string;
    lastName: string;
    email?: string;
    canSubstitute?: boolean;
    locationIds?: string[];
  }) => api.post<Employee>('/employees', data).then((r) => r.data),
  update: (id: string, data: {
    firstName?: string;
    lastName?: string;
    email?: string | null;
    canSubstitute?: boolean;
  }) => api.patch<Employee>(`/employees/${id}`, data).then((r) => r.data),
  delete: (id: string) => api.delete(`/employees/${id}`),

  // Location assignments
  assignLocation: (employeeId: string, locationId: string) =>
    api.post(`/employees/${employeeId}/locations/${locationId}`).then((r) => r.data),
  updateAssignmentHours: (employeeId: string, locationId: string, maxDeployableHours: number | null) =>
    api.patch(`/employees/${employeeId}/locations/${locationId}`, { maxDeployableHours }).then((r) => r.data),
  removeLocation: (employeeId: string, locationId: string) =>
    api.delete(`/employees/${employeeId}/locations/${locationId}`),

  // Availability
  getAvailabilities: (employeeId: string) =>
    api.get<EmployeeAvailability[]>(`/employees/${employeeId}/availabilities`).then((r) => r.data),
  addAvailability: (employeeId: string, data: { dayOfWeek: number; startTime: string; endTime: string }) =>
    api.post<EmployeeAvailability>(`/employees/${employeeId}/availabilities`, data).then((r) => r.data),
  removeAvailability: (availabilityId: string) =>
    api.delete(`/employees/availabilities/${availabilityId}`),

  // Link user
  linkUser: (employeeId: string, userId: string) =>
    api.post(`/employees/${employeeId}/link-user/${userId}`).then((r) => r.data),
  unlinkUser: (employeeId: string) =>
    api.delete(`/employees/${employeeId}/link-user`),
};
