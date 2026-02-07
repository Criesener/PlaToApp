import { UserRole } from '../constants';

export interface UserBase {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  isActive: boolean;
  isSuperAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserWithRoles extends UserBase {
  businessRoles: UserBusinessRoleDto[];
  locationRoles: UserLocationRoleDto[];
}

export interface UserBusinessRoleDto {
  id: string;
  businessId: string;
  businessName: string;
  role: string;
}

export interface UserLocationRoleDto {
  id: string;
  locationId: string;
  locationName: string;
  role: UserRole;
}

export interface CreateUserDto {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface UpdateUserDto {
  email?: string;
  firstName?: string;
  lastName?: string;
  isActive?: boolean;
}

export interface UpdateProfileDto {
  firstName?: string;
  lastName?: string;
  avatarUrl?: string | null;
}

export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
}
