import api from './api';

export interface LoginData {
  email: string;
  password: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  isActive: boolean;
  isSuperAdmin: boolean;
  businessRoles: Array<{
    id: string;
    businessId: string;
    businessName: string;
    role: string;
  }>;
  locationRoles: Array<{
    id: string;
    locationId: string;
    locationName: string;
    role: string;
  }>;
}

export async function login(data: LoginData): Promise<AuthTokens> {
  const res = await api.post<AuthTokens>('/auth/login', data);
  return res.data;
}

export async function fetchCurrentUser(): Promise<User> {
  const res = await api.get<User>('/users/me');
  return res.data;
}

export async function logout(): Promise<void> {
  const refreshToken = localStorage.getItem('refreshToken');
  if (refreshToken) {
    try {
      await api.post('/auth/logout', { refreshToken });
    } catch {
      // Ignore logout errors
    }
  }
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
}
