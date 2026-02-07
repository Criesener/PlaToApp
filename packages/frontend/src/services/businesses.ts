import api from './api';

export interface Business {
  id: string;
  name: string;
  crossBusinessVisibility: boolean;
  createdAt: string;
  updatedAt: string;
  locations?: Array<{ id: string; name: string }>;
}

export interface BusinessAdmin {
  id: string;
  userId: string;
  businessId: string;
  role: string;
  user: { id: string; email: string; firstName: string; lastName: string };
}

export const businessesApi = {
  list: () => api.get<Business[]>('/businesses').then((r) => r.data),
  get: (id: string) => api.get<Business>(`/businesses/${id}`).then((r) => r.data),
  create: (data: { name: string; crossBusinessVisibility?: boolean }) =>
    api.post<Business>('/businesses', data).then((r) => r.data),
  update: (id: string, data: { name?: string; crossBusinessVisibility?: boolean }) =>
    api.patch<Business>(`/businesses/${id}`, data).then((r) => r.data),
  delete: (id: string) => api.delete(`/businesses/${id}`),
  getAdmins: (id: string) =>
    api.get<BusinessAdmin[]>(`/businesses/${id}/admins`).then((r) => r.data),
  assignAdmin: (businessId: string, userId: string) =>
    api.post(`/businesses/${businessId}/admins/${userId}`),
  removeAdmin: (businessId: string, userId: string) =>
    api.delete(`/businesses/${businessId}/admins/${userId}`),
};
