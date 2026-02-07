import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PublicScheduleService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get a public schedule for a location.
   * Requirements:
   * - Location visibility must be PUBLIC
   * - WeekPlan must be released and publicly shared
   * - No employee names returned — just staffed/unstaffed per slot
   */
  async getPublicSchedule(locationId: string, weekStartDate?: string) {
    const location = await this.prisma.location.findUnique({
      where: { id: locationId },
      select: { id: true, name: true, visibility: true, weekStartDay: true },
    });

    if (!location) {
      throw new NotFoundException('Location not found');
    }

    if (location.visibility !== 'PUBLIC') {
      throw new ForbiddenException('This schedule is not publicly accessible');
    }

    // Find the matching week plan (or most recent released+shared plan)
    const where: any = {
      locationId,
      isReleased: true,
      isPubliclyShared: true,
    };

    if (weekStartDate) {
      where.weekStartDate = new Date(weekStartDate);
    }

    const weekPlan = await this.prisma.weekPlan.findFirst({
      where,
      orderBy: { weekStartDate: 'desc' },
      include: {
        slots: {
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
          select: {
            id: true,
            date: true,
            startTime: true,
            endTime: true,
            status: true,
            assignedEmployeeId: true,
          },
        },
      },
    });

    if (!weekPlan) {
      throw new NotFoundException('No published schedule found for this location');
    }

    return {
      locationId: location.id,
      locationName: location.name,
      weekStartDate: weekPlan.weekStartDate,
      weekPlanId: weekPlan.id,
      slots: weekPlan.slots.map((slot) => ({
        id: slot.id,
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        isStaffed: slot.assignedEmployeeId !== null,
        status: slot.status === 'UNASSIGNED' ? 'UNSTAFFED' : 'STAFFED',
      })),
    };
  }

  /**
   * List publicly available locations (visibility = PUBLIC).
   */
  async listPublicLocations() {
    return this.prisma.location.findMany({
      where: { visibility: 'PUBLIC' },
      select: {
        id: true,
        name: true,
        address: true,
        weekStartDay: true,
      },
      orderBy: { name: 'asc' },
    });
  }
}
