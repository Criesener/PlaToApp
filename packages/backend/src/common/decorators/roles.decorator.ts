import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

export interface RoleRequirement {
  role: string;
  context?: 'business' | 'location';
  paramKey?: string; // which route param holds the business/location ID
}

// Usage: @Roles({ role: 'SUPER_ADMIN' })
// Usage: @Roles({ role: 'BUSINESS_ADMIN', context: 'business', paramKey: 'businessId' })
// Usage: @Roles({ role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' })
// Multiple: @Roles({ role: 'SUPER_ADMIN' }, { role: 'BUSINESS_ADMIN', context: 'business', paramKey: 'businessId' })
export const Roles = (...roles: RoleRequirement[]) => SetMetadata(ROLES_KEY, roles);
