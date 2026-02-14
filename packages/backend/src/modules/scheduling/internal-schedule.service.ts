import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class InternalScheduleService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get the internal schedule for a location.
   * Requirements:
   * - User must have a role at this location (ADMIN, MANAGER, or EMPLOYEE)
   * - Location visibility must be PUBLIC or INTERNAL
   * - Returns full schedule with employee names (colleagues' schedules)
   */
  async getInternalSchedule(
    locationId: string,
    userId: string,
    weekStartDate?: string,
  ) {
    const location = await this.prisma.location.findUnique({
      where: { id: locationId },
      select: { id: true, name: true, visibility: true, weekStartDay: true },
    });

    if (!location) {
      throw new NotFoundException('Location not found');
    }

    if (location.visibility === 'PRIVATE') {
      throw new ForbiddenException(
        'This schedule is only accessible to administrators',
      );
    }

    // Check that user has a role at this location
    const userRole = await this.prisma.userLocationRole.findFirst({
      where: { userId, locationId },
    });

    // Also check if user is linked to an employee at this location
    const employeeAssignment = await this.prisma.employee.findFirst({
      where: {
        userId,
        locationAssignments: { some: { locationId } },
      },
    });

    // Also check if user is a SuperAdmin
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isSuperAdmin: true },
    });

    if (!userRole && !employeeAssignment && !user?.isSuperAdmin) {
      throw new ForbiddenException(
        'You do not have access to this location schedule',
      );
    }

    // Find the matching week plan (show all plans to employees, not just released)
    const where: any = { locationId };

    if (weekStartDate) {
      where.weekStartDate = new Date(weekStartDate);
    }

    const weekPlan = await this.prisma.weekPlan.findFirst({
      where,
      orderBy: { weekStartDate: 'desc' },
      include: {
        slots: {
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
          include: {
            assignedEmployee: {
              select: { id: true, firstName: true, lastName: true },
            },
            suggestions: {
              include: {
                employee: {
                  select: { id: true, firstName: true, lastName: true },
                },
              },
            },
          },
        },
      },
    });

    if (!weekPlan) {
      throw new NotFoundException(
        'No schedule found for this location',
      );
    }

    return {
      locationId: location.id,
      locationName: location.name,
      weekStartDate: weekPlan.weekStartDate,
      weekPlanId: weekPlan.id,
      isReleased: weekPlan.isReleased,
      currentEmployeeId: employeeAssignment?.id ?? null,
      slots: weekPlan.slots.map((slot) => ({
        id: slot.id,
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        status: slot.status,
        needsSubstitute: slot.needsSubstitute,
        assignedEmployee: slot.assignedEmployee
          ? {
              id: slot.assignedEmployee.id,
              firstName: slot.assignedEmployee.firstName,
              lastName: slot.assignedEmployee.lastName,
            }
          : null,
        suggestions: slot.suggestions.map((s) => ({
          id: s.id,
          employeeId: s.employeeId,
          suggestedBy: s.suggestedBy,
          isApproved: s.isApproved,
          employee: s.employee,
        })),
      })),
    };
  }

  /**
   * Get all released week plans for a location (for the date picker).
   */
  async listReleasedWeeks(locationId: string, userId: string) {
    // Same access check
    const location = await this.prisma.location.findUnique({
      where: { id: locationId },
      select: { visibility: true },
    });

    if (!location || location.visibility === 'PRIVATE') {
      throw new ForbiddenException('Access denied');
    }

    const userRole = await this.prisma.userLocationRole.findFirst({
      where: { userId, locationId },
    });
    const employeeAssignment = await this.prisma.employee.findFirst({
      where: {
        userId,
        locationAssignments: { some: { locationId } },
      },
    });
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isSuperAdmin: true },
    });

    if (!userRole && !employeeAssignment && !user?.isSuperAdmin) {
      throw new ForbiddenException('Access denied');
    }

    return this.prisma.weekPlan.findMany({
      where: { locationId },
      select: {
        id: true,
        weekStartDate: true,
        isReleased: true,
        releasedAt: true,
      },
      orderBy: { weekStartDate: 'desc' },
    });
  }
}
