import api from './api';
import type { User } from './auth';

export async function getProfile(): Promise<User> {
  const res = await api.get<User>('/profile');
  return res.data;
}

export async function updateProfile(data: {
  firstName?: string;
  lastName?: string;
}): Promise<User> {
  const res = await api.patch<User>('/profile', data);
  return res.data;
}

export async function uploadAvatar(file: File): Promise<User> {
  const formData = new FormData();
  formData.append('avatar', file);
  const res = await api.post<User>('/profile/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
}

export async function deleteAvatar(): Promise<User> {
  const res = await api.delete<User>('/profile/avatar');
  return res.data;
}

export async function changePassword(data: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ message: string }> {
  const res = await api.post<{ message: string }>(
    '/profile/change-password',
    data,
  );
  return res.data;
}
