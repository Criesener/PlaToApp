import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, RoleRequirement } from '../decorators/roles.decorator';
import { PrismaService } from '../../modules/prisma/prisma.service';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<RoleRequirement[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true; // No role requirement, allow access
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      return false;
    }

    // SuperAdmin always has access
    if (user.isSuperAdmin) {
      return true;
    }

    // Check if any of the role requirements are satisfied (OR logic)
    for (const req of requiredRoles) {
      if (req.role === 'SUPER_ADMIN') {
        // Only superadmins pass this, and we already checked above
        continue;
      }

      if (req.context === 'business' && req.paramKey) {
        const businessId = request.params[req.paramKey] || request.body?.[req.paramKey];
        if (businessId) {
          const role = await this.prisma.userBusinessRole.findFirst({
            where: {
              userId: user.id,
              businessId,
              role: req.role,
            },
          });
          if (role) return true;
        }
      } else if (req.context === 'location' && req.paramKey) {
        const locationId = request.params[req.paramKey] || request.body?.[req.paramKey];
        if (locationId) {
          const role = await this.prisma.userLocationRole.findFirst({
            where: {
              userId: user.id,
              locationId,
              role: req.role,
            },
          });
          if (role) return true;

          // Also check if user is Business Admin for the location's business
          if (req.role === 'LOCATION_ADMIN') {
            const location = await this.prisma.location.findUnique({
              where: { id: locationId },
              select: { businessId: true },
            });
            if (location) {
              const bizRole = await this.prisma.userBusinessRole.findFirst({
                where: {
                  userId: user.id,
                  businessId: location.businessId,
                  role: 'BUSINESS_ADMIN',
                },
              });
              if (bizRole) return true;
            }
          }
        }
      }
    }

    return false;
  }
}
