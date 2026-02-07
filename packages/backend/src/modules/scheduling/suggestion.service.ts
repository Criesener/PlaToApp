import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SuggestionService {
  constructor(private prisma: PrismaService) {}

  /**
   * Employee volunteers for a slot (self-suggestion).
   * Requires the user to have a linked employee record.
   */
  async suggestSelf(slotId: string, userId: string) {
    const slot = await this.prisma.scheduleSlot.findUnique({
      where: { id: slotId },
      include: { weekPlan: true },
    });
    if (!slot) throw new NotFoundException('Slot not found');

    // Find employee linked to this user
    const employee = await this.prisma.employee.findUnique({
      where: { userId },
    });
    if (!employee) {
      throw new ForbiddenException('No employee record linked to your account');
    }

    // Check employee is assigned to this location
    const assignment = await this.prisma.employeeLocationAssignment.findUnique({
      where: {
        employeeId_locationId: {
          employeeId: employee.id,
          locationId: slot.weekPlan.locationId,
        },
      },
    });
    if (!assignment) {
      throw new ForbiddenException('You are not assigned to this location');
    }

    // Check slot is unassigned or auto-suggested (accepting volunteers)
    if (slot.status !== 'UNASSIGNED' && slot.status !== 'AUTO_SUGGESTED') {
      throw new BadRequestException('This slot is not available for suggestions');
    }

    // Check for duplicate suggestion
    const existing = await this.prisma.scheduleSuggestion.findFirst({
      where: {
        scheduleSlotId: slotId,
        employeeId: employee.id,
      },
    });
    if (existing) {
      throw new BadRequestException('You have already suggested yourself for this slot');
    }

    const suggestion = await this.prisma.scheduleSuggestion.create({
      data: {
        scheduleSlotId: slotId,
        employeeId: employee.id,
        suggestedBy: 'EMPLOYEE',
      },
      include: {
        employee: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });

    // Update slot status to SELF_SUGGESTED if it was UNASSIGNED
    if (slot.status === 'UNASSIGNED') {
      await this.prisma.scheduleSlot.update({
        where: { id: slotId },
        data: { status: 'SELF_SUGGESTED' },
      });
    }

    return suggestion;
  }

  /**
   * Admin approves or rejects a suggestion.
   * If approved, the employee is assigned to the slot.
   */
  async approveSuggestion(
    suggestionId: string,
    isApproved: boolean,
    userId: string,
  ) {
    const suggestion = await this.prisma.scheduleSuggestion.findUnique({
      where: { id: suggestionId },
      include: {
        scheduleSlot: { include: { weekPlan: true } },
        employee: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });
    if (!suggestion) throw new NotFoundException('Suggestion not found');

    // Update suggestion
    await this.prisma.scheduleSuggestion.update({
      where: { id: suggestionId },
      data: { isApproved },
    });

    if (isApproved) {
      // Assign employee to the slot
      await this.prisma.scheduleSlot.update({
        where: { id: suggestion.scheduleSlotId },
        data: {
          assignedEmployeeId: suggestion.employeeId,
          status: 'ASSIGNED',
        },
      });

      // Track modification
      await this.prisma.weekPlan.update({
        where: { id: suggestion.scheduleSlot.weekPlanId },
        data: {
          lastModifiedAt: new Date(),
          lastModifiedById: userId,
        },
      });
    }

    return this.prisma.scheduleSuggestion.findUnique({
      where: { id: suggestionId },
      include: {
        employee: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });
  }

  /**
   * Get all suggestions for a week plan.
   */
  async getByWeekPlan(weekPlanId: string) {
    return this.prisma.scheduleSuggestion.findMany({
      where: {
        scheduleSlot: { weekPlanId },
      },
      include: {
        employee: {
          select: { id: true, firstName: true, lastName: true },
        },
        scheduleSlot: {
          select: {
            id: true,
            date: true,
            startTime: true,
            endTime: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
