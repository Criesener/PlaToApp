import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from './activity.service';

@Injectable()
export class SuggestionService {
  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
  ) {}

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

    // Check slot is available for suggestions:
    // - unassigned or auto-suggested slots
    // - slots flagged as needing a substitute
    const isOpenSlot = slot.status === 'UNASSIGNED' || slot.status === 'AUTO_SUGGESTED';
    if (!isOpenSlot && !slot.needsSubstitute) {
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

    // Log activity
    await this.activityService.log(slot.weekPlanId, 'SUGGEST_SELF', userId, {
      employeeName: `${employee.firstName} ${employee.lastName}`,
      date: slot.date.toISOString().slice(0, 10),
      startTime: slot.startTime,
      endTime: slot.endTime,
    });

    return suggestion;
  }

  /**
   * Employee requests a substitute for their assigned shift.
   * Flags the slot so other employees can see it and volunteer.
   */
  async requestSubstitute(slotId: string, userId: string) {
    const slot = await this.prisma.scheduleSlot.findUnique({
      where: { id: slotId },
      include: { weekPlan: true, assignedEmployee: true },
    });
    if (!slot) throw new NotFoundException('Slot not found');

    // Find employee linked to this user
    const employee = await this.prisma.employee.findUnique({
      where: { userId },
    });
    if (!employee) {
      throw new ForbiddenException('No employee record linked to your account');
    }

    // Only the assigned employee can request a substitute
    if (slot.assignedEmployeeId !== employee.id) {
      throw new ForbiddenException('You are not assigned to this slot');
    }

    // Toggle the flag
    const updated = await this.prisma.scheduleSlot.update({
      where: { id: slotId },
      data: { needsSubstitute: !slot.needsSubstitute },
    });

    // Log activity
    const action = updated.needsSubstitute ? 'REQUEST_SUBSTITUTE' : 'CANCEL_SUBSTITUTE';
    await this.activityService.log(slot.weekPlanId, action, userId, {
      employeeName: `${employee.firstName} ${employee.lastName}`,
      date: slot.date.toISOString().slice(0, 10),
      startTime: slot.startTime,
      endTime: slot.endTime,
    });

    return { needsSubstitute: updated.needsSubstitute };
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
          needsSubstitute: false,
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

    // Log activity
    const action = isApproved ? 'SUGGESTION_APPROVED' : 'SUGGESTION_REJECTED';
    await this.activityService.log(
      suggestion.scheduleSlot.weekPlanId,
      action,
      userId,
      {
        employeeName: `${suggestion.employee.firstName} ${suggestion.employee.lastName}`,
        date: suggestion.scheduleSlot.date.toISOString().slice(0, 10),
        startTime: suggestion.scheduleSlot.startTime,
        endTime: suggestion.scheduleSlot.endTime,
      },
    );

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
