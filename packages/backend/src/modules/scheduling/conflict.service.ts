import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { meetingOccursOnDate } from './meeting.service';

export interface ConflictInfo {
  slotId: string;
  date: string;
  startTime: string;
  endTime: string;
  employeeId: string;
  employeeName: string;
  reason: 'ABSENCE' | 'VACATION' | 'UNAVAILABLE' | 'MAX_HOURS' | 'MAX_DEPLOYMENTS' | 'MEETING';
  detail: string;
  /** Structured data for frontend i18n */
  absenceTypeName?: string;
  absenceTime?: string;
  absenceNote?: string;
  vacationStart?: string;
  vacationEnd?: string;
  count?: number;
  max?: number;
  totalHours?: number;
  maxHours?: number;
  meetingName?: string;
}

@Injectable()
export class ConflictService {
  constructor(private prisma: PrismaService) {}

  /**
   * Detect conflicts for all assigned slots in a week plan.
   * Returns a list of conflicts with details.
   */
  async detectConflicts(weekPlanId: string): Promise<ConflictInfo[]> {
    const plan = await this.prisma.weekPlan.findUnique({
      where: { id: weekPlanId },
      include: {
        location: true,
        slots: {
          where: {
            assignedEmployeeId: { not: null },
          },
          include: {
            assignedEmployee: {
              include: {
                availabilities: true,
                absences: { include: { absenceType: true } },
                vacations: true,
              },
            },
          },
        },
      },
    });

    if (!plan) throw new NotFoundException('Week plan not found');

    // Load active recurring meetings with participants
    const activeMeetings = await this.prisma.recurringMeeting.findMany({
      where: { isActive: true },
      include: {
        participants: { select: { employeeId: true } },
      },
    });

    // Build employee → meetings lookup
    const meetingsByEmployee = new Map<string, Array<{ name: string; dayOfWeek: number; startTime: string; endTime: string; recurrenceWeeks: number; anchorDate: Date }>>();
    for (const meeting of activeMeetings) {
      for (const p of meeting.participants) {
        if (!meetingsByEmployee.has(p.employeeId)) meetingsByEmployee.set(p.employeeId, []);
        meetingsByEmployee.get(p.employeeId)!.push({
          name: meeting.name,
          dayOfWeek: meeting.dayOfWeek,
          startTime: meeting.startTime,
          endTime: meeting.endTime,
          recurrenceWeeks: meeting.recurrenceWeeks,
          anchorDate: meeting.anchorDate,
        });
      }
    }

    const conflicts: ConflictInfo[] = [];
    const weekEnd = new Date(plan.weekStartDate);
    weekEnd.setDate(weekEnd.getDate() + 6);

    // Track hours and deployments per employee
    const employeeHours = new Map<string, number>();
    const employeeDayCount = new Map<string, number>();

    // First pass: count hours and deployments
    for (const slot of plan.slots) {
      if (!slot.assignedEmployee) continue;
      const empId = slot.assignedEmployee.id;
      const hours = this.slotDurationHours(slot.startTime, slot.endTime);
      employeeHours.set(empId, (employeeHours.get(empId) || 0) + hours);
      const dayKey = `${empId}-${this.dateToString(new Date(slot.date))}`;
      employeeDayCount.set(dayKey, (employeeDayCount.get(dayKey) || 0) + 1);
    }

    for (const slot of plan.slots) {
      if (!slot.assignedEmployee) continue;

      const emp = slot.assignedEmployee;
      const slotDate = this.dateToString(new Date(slot.date));
      const slotDow = new Date(slot.date).getDay();
      const empName = `${emp.firstName} ${emp.lastName}`;

      // 1. Check availability
      const isAvailable = emp.availabilities.some(
        (a) =>
          a.dayOfWeek === slotDow &&
          a.startTime <= slot.startTime &&
          a.endTime >= slot.endTime,
      );
      if (!isAvailable) {
        conflicts.push({
          slotId: slot.id,
          date: slotDate,
          startTime: slot.startTime,
          endTime: slot.endTime,
          employeeId: emp.id,
          employeeName: empName,
          reason: 'UNAVAILABLE',
          detail: `${empName} has no availability covering ${slot.startTime}-${slot.endTime} on this day`,
        });
      }

      // 2. Check absences
      for (const absence of emp.absences) {
        const abStart = this.dateToString(new Date(absence.startDate));
        const abEnd = this.dateToString(new Date(absence.endDate));
        if (slotDate < abStart || slotDate > abEnd) continue;

        // Full-day absence
        if (!absence.startTime && !absence.endTime) {
          conflicts.push({
            slotId: slot.id,
            date: slotDate,
            startTime: slot.startTime,
            endTime: slot.endTime,
            employeeId: emp.id,
            employeeName: empName,
            reason: 'ABSENCE',
            detail: `${empName} has ${absence.absenceType.name} on ${slotDate}`,
            absenceTypeName: absence.absenceType.name,
            absenceNote: absence.note || undefined,
          });
          break;
        }

        // Partial day — check overlap
        if (
          absence.startTime &&
          absence.endTime &&
          slot.startTime < absence.endTime &&
          slot.endTime > absence.startTime
        ) {
          conflicts.push({
            slotId: slot.id,
            date: slotDate,
            startTime: slot.startTime,
            endTime: slot.endTime,
            employeeId: emp.id,
            employeeName: empName,
            reason: 'ABSENCE',
            detail: `${empName} has ${absence.absenceType.name} ${absence.startTime}-${absence.endTime} on ${slotDate}`,
            absenceTypeName: absence.absenceType.name,
            absenceTime: `${absence.startTime}-${absence.endTime}`,
            absenceNote: absence.note || undefined,
          });
        }
      }

      // 3. Check vacations
      for (const vacation of emp.vacations) {
        const vStart = this.dateToString(new Date(vacation.startDate));
        const vEnd = this.dateToString(new Date(vacation.endDate));
        if (slotDate >= vStart && slotDate <= vEnd) {
          conflicts.push({
            slotId: slot.id,
            date: slotDate,
            startTime: slot.startTime,
            endTime: slot.endTime,
            employeeId: emp.id,
            employeeName: empName,
            reason: 'VACATION',
            detail: `${empName} is on vacation ${vStart} to ${vEnd}`,
            vacationStart: vStart,
            vacationEnd: vEnd,
          });
        }
      }

      // 4. Check max deployments per day
      const dayKey = `${emp.id}-${slotDate}`;
      const dayCount = employeeDayCount.get(dayKey) || 0;
      if (dayCount > plan.location.maxDeploymentsPerDay) {
        conflicts.push({
          slotId: slot.id,
          date: slotDate,
          startTime: slot.startTime,
          endTime: slot.endTime,
          employeeId: emp.id,
          employeeName: empName,
          reason: 'MAX_DEPLOYMENTS',
          detail: `${empName} has ${dayCount} deployments on ${slotDate} (max: ${plan.location.maxDeploymentsPerDay})`,
          count: dayCount,
          max: plan.location.maxDeploymentsPerDay,
        });
      }

      // 5. Check max deployable hours (employee-level)
      if (emp.maxDeployableHours !== undefined && emp.maxDeployableHours !== null) {
        const maxH = Number(emp.maxDeployableHours);
        const totalH = employeeHours.get(emp.id) || 0;
        if (totalH > maxH) {
          conflicts.push({
            slotId: slot.id,
            date: slotDate,
            startTime: slot.startTime,
            endTime: slot.endTime,
            employeeId: emp.id,
            employeeName: empName,
            reason: 'MAX_HOURS',
            detail: `${empName} has ${totalH}h assigned this week (max: ${maxH}h)`,
            totalHours: totalH,
            maxHours: maxH,
          });
        }
      }

      // 6. Check recurring meetings
      const empMeetings = meetingsByEmployee.get(emp.id) || [];
      for (const meeting of empMeetings) {
        if (
          meetingOccursOnDate(meeting, slotDate) &&
          slot.startTime < meeting.endTime &&
          slot.endTime > meeting.startTime
        ) {
          conflicts.push({
            slotId: slot.id,
            date: slotDate,
            startTime: slot.startTime,
            endTime: slot.endTime,
            employeeId: emp.id,
            employeeName: empName,
            reason: 'MEETING',
            detail: `${empName} has meeting "${meeting.name}" ${meeting.startTime}-${meeting.endTime}`,
            meetingName: meeting.name,
          });
        }
      }
    }

    // Mark conflicted slots in DB
    const conflictSlotIds = [...new Set(conflicts.map((c) => c.slotId))];
    if (conflictSlotIds.length > 0) {
      await this.prisma.scheduleSlot.updateMany({
        where: { id: { in: conflictSlotIds } },
        data: { status: 'CONFLICT' },
      });
    }

    return conflicts;
  }

  /**
   * Check if a specific employee assignment would cause conflicts.
   */
  async checkAssignmentConflicts(
    slotId: string,
    employeeId: string,
  ): Promise<ConflictInfo[]> {
    const slot = await this.prisma.scheduleSlot.findUnique({
      where: { id: slotId },
      include: { weekPlan: { include: { location: true } } },
    });
    if (!slot) return [];

    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        availabilities: true,
        absences: { include: { absenceType: true } },
        vacations: true,
      },
    });
    if (!employee) return [];

    const conflicts: ConflictInfo[] = [];
    const slotDate = this.dateToString(new Date(slot.date));
    const empName = `${employee.firstName} ${employee.lastName}`;

    // Simplified: just check availability, absence, vacation for this single slot
    const slotDow = new Date(slot.date).getDay();
    const isAvailable = employee.availabilities.some(
      (a) =>
        a.dayOfWeek === slotDow &&
        a.startTime <= slot.startTime &&
        a.endTime >= slot.endTime,
    );
    if (!isAvailable) {
      conflicts.push({
        slotId: slot.id,
        date: slotDate,
        startTime: slot.startTime,
        endTime: slot.endTime,
        employeeId: employee.id,
        employeeName: empName,
        reason: 'UNAVAILABLE',
        detail: `${empName} has no availability for this time slot`,
      });
    }

    return conflicts;
  }

  /**
   * Check if creating an absence/vacation for an employee would conflict
   * with any existing assigned schedule slots.
   */
  async checkAbsenceConflicts(
    employeeId: string,
    startDate: string,
    endDate: string,
    startTime?: string | null,
    endTime?: string | null,
  ): Promise<{
    slotId: string;
    date: string;
    startTime: string;
    endTime: string;
    locationName: string;
    weekPlanId: string;
  }[]> {
    // Find all assigned slots for this employee in the date range
    const slots = await this.prisma.scheduleSlot.findMany({
      where: {
        assignedEmployeeId: employeeId,
        date: {
          gte: new Date(startDate),
          lte: new Date(endDate),
        },
        weekPlan: {
          isReleased: true,
        },
      },
      include: {
        weekPlan: {
          include: { location: { select: { name: true } } },
        },
      },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });

    // If absence has specific times, only return slots that overlap
    if (startTime && endTime) {
      return slots
        .filter((slot) => {
          const slotDate = this.dateToString(new Date(slot.date));
          // On the first day, only conflict if slot overlaps with absence start time
          if (slotDate === startDate && slotDate === endDate) {
            return slot.startTime < endTime && slot.endTime > startTime;
          }
          if (slotDate === startDate) {
            return slot.endTime > startTime;
          }
          if (slotDate === endDate) {
            return slot.startTime < endTime;
          }
          // Middle days: full conflict
          return true;
        })
        .map((slot) => ({
          slotId: slot.id,
          date: this.dateToString(new Date(slot.date)),
          startTime: slot.startTime,
          endTime: slot.endTime,
          locationName: slot.weekPlan.location.name,
          weekPlanId: slot.weekPlanId,
        }));
    }

    // Full-day absence: all slots in range conflict
    return slots.map((slot) => ({
      slotId: slot.id,
      date: this.dateToString(new Date(slot.date)),
      startTime: slot.startTime,
      endTime: slot.endTime,
      locationName: slot.weekPlan.location.name,
      weekPlanId: slot.weekPlanId,
    }));
  }

  private slotDurationHours(startTime: string, endTime: string): number {
    const [sh, sm] = startTime.split(':').map(Number);
    const [eh, em] = endTime.split(':').map(Number);
    return (eh * 60 + em - (sh * 60 + sm)) / 60;
  }

  private dateToString(d: Date): string {
    return d.toISOString().split('T')[0];
  }
}
