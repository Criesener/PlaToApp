import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from './activity.service';
import { MeetingService, MeetingTimeBlock, meetingOccursOnDate } from './meeting.service';
import { SlotStatus } from '@prisma/client';

interface SlotWithMeta {
  id: string;
  weekPlanId: string;
  date: Date;
  startTime: string;
  endTime: string;
  assignedEmployeeId: string | null;
  status: SlotStatus;
  isCritical: boolean;
}

interface CandidateEmployee {
  id: string;
  firstName: string;
  lastName: string;
  maxDeployableHours: number | null;
  canSubstitute: boolean;
  availabilities: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
}

@Injectable()
export class AutoAssignService {
  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
    private meetingService: MeetingService,
  ) {}

  /**
   * Auto-assign employees to unassigned slots in a week plan.
   *
   * Priority:
   * 1. Critical intervals first (from operating interval isCritical)
   * 2. Fewest available alternatives (hardest to fill first)
   * 3. Even workload distribution (least assigned hours first)
   */
  async autoAssign(weekPlanId: string, userId: string) {
    const plan = await this.prisma.weekPlan.findUnique({
      where: { id: weekPlanId },
      include: {
        location: {
          include: {
            operatingIntervals: true,
            exceptions: { include: { intervals: true } },
          },
        },
        slots: true,
      },
    });
    if (!plan) throw new NotFoundException('Week plan not found');

    // Clear previous auto-suggested slots back to unassigned
    // Preserve CONFLICT slots that have been acknowledged
    await this.prisma.scheduleSlot.updateMany({
      where: {
        weekPlanId,
        status: 'AUTO_SUGGESTED',
      },
      data: {
        assignedEmployeeId: null,
        status: 'UNASSIGNED',
        needsSubstitute: false,
      },
    });
    await this.prisma.scheduleSlot.updateMany({
      where: {
        weekPlanId,
        status: 'CONFLICT',
        conflictAcknowledged: false,
      },
      data: {
        assignedEmployeeId: null,
        status: 'UNASSIGNED',
        needsSubstitute: false,
      },
    });

    // Clear suggestions for all slots in this plan
    await this.prisma.scheduleSuggestion.deleteMany({
      where: { scheduleSlot: { weekPlanId } },
    });

    // Re-fetch slots after clearing
    const freshSlots = await this.prisma.scheduleSlot.findMany({
      where: { weekPlanId },
    });
    plan.slots = freshSlots;

    // Get employees assigned to this location
    const assignments = await this.prisma.employeeLocationAssignment.findMany({
      where: { locationId: plan.locationId },
      include: {
        employee: {
          include: {
            availabilities: true,
            absences: true,
            vacations: true,
            assignedSlots: {
              where: {
                weekPlan: {
                  weekStartDate: plan.weekStartDate,
                },
              },
            },
          },
        },
      },
    });

    const employees: CandidateEmployee[] = assignments.map((a) => ({
      id: a.employee.id,
      firstName: a.employee.firstName,
      lastName: a.employee.lastName,
      maxDeployableHours: a.maxDeployableHours
        ? Number(a.maxDeployableHours)
        : null,
      canSubstitute: a.employee.canSubstitute,
      availabilities: a.employee.availabilities,
    }));

    // Build meeting schedule map for all employees
    const employeeIds = employees.map((e) => e.id);
    const meetingMap = await this.meetingService.getEmployeeMeetings(employeeIds);

    // Load cross-location slots: all slots for these employees in the same week at OTHER locations
    const weekEnd = new Date(plan.weekStartDate);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const crossLocationSlots = await this.prisma.scheduleSlot.findMany({
      where: {
        assignedEmployeeId: { in: employeeIds },
        date: { gte: plan.weekStartDate, lte: weekEnd },
        weekPlan: { locationId: { not: plan.locationId } },
      },
      select: {
        assignedEmployeeId: true,
        date: true,
        startTime: true,
        endTime: true,
      },
    });
    // Build lookup: employeeId-date → [{startTime, endTime}]
    const crossLocationByEmpDate = new Map<string, { startTime: string; endTime: string }[]>();
    for (const s of crossLocationSlots) {
      if (!s.assignedEmployeeId) continue;
      const key = `${s.assignedEmployeeId}-${this.dateToString(new Date(s.date))}`;
      if (!crossLocationByEmpDate.has(key)) crossLocationByEmpDate.set(key, []);
      crossLocationByEmpDate.get(key)!.push({ startTime: s.startTime, endTime: s.endTime });
    }

    // Build criticality lookup from operating intervals and exceptions
    const criticalMap = this.buildCriticalMap(plan.location);

    // Get all unassigned slots
    const unassignedSlots = plan.slots
      .filter((s) => s.status === 'UNASSIGNED')
      .map((s) => ({
        ...s,
        isCritical: this.isSlotCritical(s, criticalMap),
      }));

    // Get absences and vacations for the week (reuse weekEnd from above)
    const absences = await this.prisma.absence.findMany({
      where: {
        employee: {
          locationAssignments: { some: { locationId: plan.locationId } },
        },
        startDate: { lte: weekEnd },
        endDate: { gte: plan.weekStartDate },
      },
    });
    const vacations = await this.prisma.vacation.findMany({
      where: {
        employee: {
          locationAssignments: { some: { locationId: plan.locationId } },
        },
        startDate: { lte: weekEnd },
        endDate: { gte: plan.weekStartDate },
      },
    });

    // Track assigned hours per employee for even distribution
    const assignedHours = new Map<string, number>();
    const assignedCountPerDay = new Map<string, number>(); // "empId-date" → count
    const assignedTimesPerDay = new Map<string, string[]>(); // "empId-date" → ["start-end", ...]

    // Initialize from existing assignments (count all assigned/auto-suggested slots)
    for (const slot of plan.slots) {
      if (slot.assignedEmployeeId && (slot.status === 'ASSIGNED' || slot.status === 'AUTO_SUGGESTED')) {
        const hours = this.slotDurationHours(slot.startTime, slot.endTime);
        assignedHours.set(
          slot.assignedEmployeeId,
          (assignedHours.get(slot.assignedEmployeeId) || 0) + hours,
        );
        const key = `${slot.assignedEmployeeId}-${this.dateToString(new Date(slot.date))}`;
        assignedCountPerDay.set(key, (assignedCountPerDay.get(key) || 0) + 1);
        if (!assignedTimesPerDay.has(key)) assignedTimesPerDay.set(key, []);
        assignedTimesPerDay.get(key)!.push(`${slot.startTime}-${slot.endTime}`);
      }
    }

    // Pre-sort slots: critical first, then by initial candidate count (hardest to fill first)
    const slotsWithInitialCandidates = unassignedSlots.map((slot) => ({
      slot,
      initialCandidateCount: this.findCandidates(
        slot,
        employees,
        absences,
        vacations,
        assignedHours,
        assignedCountPerDay,
        assignedTimesPerDay,
        plan.location.maxDeploymentsPerDay,
        plan.location.requireConnectedShifts,
        meetingMap,
        crossLocationByEmpDate,
      ).length,
    }));

    slotsWithInitialCandidates.sort((a, b) => {
      // Critical first
      if (a.slot.isCritical && !b.slot.isCritical) return -1;
      if (!a.slot.isCritical && b.slot.isCritical) return 1;
      // Fewest alternatives first
      return a.initialCandidateCount - b.initialCandidateCount;
    });

    let assigned = 0;
    let conflicts = 0;

    for (const { slot } of slotsWithInitialCandidates) {
      // Re-evaluate candidates with current tracking state to avoid conflicts
      const candidates = this.findCandidates(
        slot,
        employees,
        absences,
        vacations,
        assignedHours,
        assignedCountPerDay,
        assignedTimesPerDay,
        plan.location.maxDeploymentsPerDay,
        plan.location.requireConnectedShifts,
        meetingMap,
        crossLocationByEmpDate,
      );

      if (candidates.length === 0) continue;

      // Pick candidate with least assigned hours (even workload)
      candidates.sort((a, b) => {
        const hoursA = assignedHours.get(a.id) || 0;
        const hoursB = assignedHours.get(b.id) || 0;
        return hoursA - hoursB;
      });

      const chosen = candidates[0];
      const hours = this.slotDurationHours(slot.startTime, slot.endTime);

      await this.prisma.scheduleSlot.update({
        where: { id: slot.id },
        data: {
          assignedEmployeeId: chosen.id,
          status: 'AUTO_SUGGESTED',
          needsSubstitute: false,
        },
      });

      // Update tracking
      assignedHours.set(chosen.id, (assignedHours.get(chosen.id) || 0) + hours);
      const dayKey = `${chosen.id}-${this.dateToString(new Date(slot.date))}`;
      assignedCountPerDay.set(dayKey, (assignedCountPerDay.get(dayKey) || 0) + 1);
      if (!assignedTimesPerDay.has(dayKey)) assignedTimesPerDay.set(dayKey, []);
      assignedTimesPerDay.get(dayKey)!.push(`${slot.startTime}-${slot.endTime}`);

      assigned++;
    }

    // Track modification
    await this.prisma.weekPlan.update({
      where: { id: weekPlanId },
      data: {
        lastModifiedAt: new Date(),
        lastModifiedById: userId,
      },
    });

    // Log activity
    const totalUnassigned = slotsWithInitialCandidates.length - assigned;
    await this.activityService.log(weekPlanId, 'AUTO_ASSIGN', userId, {
      assigned,
      unassigned: totalUnassigned,
    });

    // Return updated plan
    const updatedPlan = await this.prisma.weekPlan.findUnique({
      where: { id: weekPlanId },
      include: {
        location: { select: { id: true, name: true } },
        releasedBy: { select: { id: true, firstName: true, lastName: true } },
        lastModifiedBy: { select: { id: true, firstName: true, lastName: true } },
        slots: {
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
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        },
      },
    });

    const totalSlots = updatedPlan!.slots.length;
    const unassignedCount = updatedPlan!.slots.filter(
      (s) => s.status === 'UNASSIGNED',
    ).length;

    return {
      assigned,
      unassigned: unassignedCount,
      conflicts,
      slots: updatedPlan!.slots,
    };
  }

  private findCandidates(
    slot: SlotWithMeta,
    employees: CandidateEmployee[],
    absences: any[],
    vacations: any[],
    assignedHours: Map<string, number>,
    assignedCountPerDay: Map<string, number>,
    assignedTimesPerDay: Map<string, string[]>,
    maxDeploymentsPerDay: number,
    requireConnectedShifts: boolean,
    meetingMap: Map<string, MeetingTimeBlock[]>,
    crossLocationByEmpDate: Map<string, { startTime: string; endTime: string }[]>,
  ): CandidateEmployee[] {
    const slotDate = this.dateToString(new Date(slot.date));
    const slotDow = new Date(slot.date).getDay();

    return employees.filter((emp) => {
      // 1. Check availability — employee must have availability covering this slot
      const available = emp.availabilities.some(
        (a) =>
          a.dayOfWeek === slotDow &&
          a.startTime <= slot.startTime &&
          a.endTime >= slot.endTime,
      );
      if (!available) return false;

      // 2. Check absences
      const hasAbsence = absences.some((ab) => {
        if (ab.employeeId !== emp.id) return false;
        const abStart = this.dateToString(new Date(ab.startDate));
        const abEnd = this.dateToString(new Date(ab.endDate));
        if (slotDate < abStart || slotDate > abEnd) return false;
        // Full day absence covers all
        if (!ab.startTime && !ab.endTime) return true;
        // Partial day — check time overlap
        if (ab.startTime && ab.endTime) {
          return slot.startTime < ab.endTime && slot.endTime > ab.startTime;
        }
        return true;
      });
      if (hasAbsence) return false;

      // 3. Check vacations
      const onVacation = vacations.some((v) => {
        if (v.employeeId !== emp.id) return false;
        const vStart = this.dateToString(new Date(v.startDate));
        const vEnd = this.dateToString(new Date(v.endDate));
        return slotDate >= vStart && slotDate <= vEnd;
      });
      if (onVacation) return false;

      // 4. Check recurring meetings — skip if employee has a meeting overlapping this slot
      const empMeetings = meetingMap.get(emp.id) || [];
      const hasMeetingConflict = empMeetings.some(
        (m) =>
          meetingOccursOnDate(m, slotDate) &&
          slot.startTime < m.endTime &&
          slot.endTime > m.startTime,
      );
      if (hasMeetingConflict) return false;

      // 4b. Check cross-location time overlap — skip if employee is assigned at another location at overlapping time
      const crossKey = `${emp.id}-${slotDate}`;
      const crossSlots = crossLocationByEmpDate.get(crossKey) || [];
      const hasCrossOverlap = crossSlots.some(
        (cs) => slot.startTime < cs.endTime && slot.endTime > cs.startTime,
      );
      if (hasCrossOverlap) return false;

      // 5. Check max deployments per day at this location
      const dayKey = `${emp.id}-${slotDate}`;
      const dayCount = assignedCountPerDay.get(dayKey) || 0;
      if (dayCount >= maxDeploymentsPerDay) return false;

      // 6. Check connected shifts — if employee already has shift(s) today,
      //    the new slot must be time-adjacent to the existing chain
      if (requireConnectedShifts && dayCount > 0) {
        const existingTimes = assignedTimesPerDay.get(dayKey) || [];
        const connects = existingTimes.some((t) => {
          const [eStart, eEnd] = t.split('-');
          return slot.startTime === eEnd || slot.endTime === eStart;
        });
        if (!connects) return false;
      }

      // 7. Check max deployable hours
      if (emp.maxDeployableHours !== null) {
        const currentHours = assignedHours.get(emp.id) || 0;
        const slotHours = this.slotDurationHours(slot.startTime, slot.endTime);
        if (currentHours + slotHours > emp.maxDeployableHours) return false;
      }

      return true;
    });
  }

  private buildCriticalMap(
    location: any,
  ): Map<string, boolean> {
    // Maps "dayOfWeek-startTime-endTime" → isCritical for operating intervals
    const map = new Map<string, boolean>();
    for (const interval of location.operatingIntervals) {
      // Mark all sub-intervals derived from this operating interval as critical
      if (interval.isCritical) {
        map.set(`${interval.dayOfWeek}-${interval.startTime}-${interval.endTime}`, true);
      }
    }
    // Also check exception intervals
    for (const ex of location.exceptions) {
      for (const interval of ex.intervals) {
        if (interval.isCritical) {
          const dateStr = this.dateToString(new Date(ex.date));
          map.set(`ex-${dateStr}-${interval.startTime}-${interval.endTime}`, true);
        }
      }
    }
    return map;
  }

  private isSlotCritical(
    slot: { date: Date; startTime: string; endTime: string },
    criticalMap: Map<string, boolean>,
  ): boolean {
    const dow = new Date(slot.date).getDay();
    const dateStr = this.dateToString(new Date(slot.date));

    // Check if exception-based critical
    for (const [key] of criticalMap) {
      if (key.startsWith(`ex-${dateStr}-`)) {
        const [, , , start, end] = key.split('-');
        // This slot falls within the critical exception interval
        if (slot.startTime >= start && slot.endTime <= end) return true;
      }
    }

    // Check if operating interval-based critical
    for (const [key] of criticalMap) {
      if (key.startsWith(`${dow}-`)) {
        const parts = key.split('-');
        const start = parts[1];
        const end = parts[2];
        if (slot.startTime >= start && slot.endTime <= end) return true;
      }
    }

    return false;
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
