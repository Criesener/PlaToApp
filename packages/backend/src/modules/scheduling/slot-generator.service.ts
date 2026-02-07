import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

interface GeneratedSlot {
  date: Date;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  isCritical: boolean;
  requiredPersonnel: number;
}

@Injectable()
export class SlotGeneratorService {
  constructor(private prisma: PrismaService) {}

  /**
   * Generate schedule slots for a week plan.
   *
   * Algorithm:
   * 1. Load location operating intervals and exceptions for the week
   * 2. For each day of the week, determine the effective intervals:
   *    - If there's an exception for that day and it's closed → skip
   *    - If there's an exception with custom intervals → use those
   *    - Otherwise → use the operating intervals for that day-of-week
   * 3. Split intervals by maxDeploymentHoursPerDay if set
   * 4. Create one slot per required-personnel per interval
   */
  async generateSlots(
    weekPlanId: string,
    locationId: string,
    weekStartDate: Date,
  ): Promise<number> {
    const location = await this.prisma.location.findUniqueOrThrow({
      where: { id: locationId },
      include: {
        operatingIntervals: true,
        exceptions: {
          include: { intervals: true },
        },
      },
    });

    const maxHours = location.maxDeploymentHoursPerDay
      ? Number(location.maxDeploymentHoursPerDay)
      : null;

    // Determine the week's start day offset (0=Sunday or 1=Monday)
    const weekStart = new Date(weekStartDate);
    const days = this.getWeekDays(weekStart);

    // Build exception lookup: date string → exception
    const exceptionMap = new Map<string, typeof location.exceptions[number]>();
    for (const ex of location.exceptions) {
      const dateStr = this.dateToString(new Date(ex.date));
      exceptionMap.set(dateStr, ex);
    }

    const slotsToCreate: Array<{
      weekPlanId: string;
      date: Date;
      startTime: string;
      endTime: string;
    }> = [];

    for (const day of days) {
      const dateStr = this.dateToString(day);
      const dayOfWeek = day.getDay(); // 0=Sunday .. 6=Saturday

      const exception = exceptionMap.get(dateStr);

      if (exception) {
        // Exception day
        if (exception.isClosed) continue; // location closed this day

        // Use exception intervals
        for (const interval of exception.intervals) {
          const split = maxHours
            ? this.splitInterval(interval.startTime, interval.endTime, maxHours)
            : [{ startTime: interval.startTime, endTime: interval.endTime }];

          for (const s of split) {
            // Create one slot per required personnel
            for (let p = 0; p < (interval.requiredPersonnel || 1); p++) {
              slotsToCreate.push({
                weekPlanId,
                date: day,
                startTime: s.startTime,
                endTime: s.endTime,
              });
            }
          }
        }
      } else {
        // Regular operating intervals for this day-of-week
        const intervals = location.operatingIntervals.filter(
          (i) => i.dayOfWeek === dayOfWeek,
        );

        for (const interval of intervals) {
          const split = maxHours
            ? this.splitInterval(interval.startTime, interval.endTime, maxHours)
            : [{ startTime: interval.startTime, endTime: interval.endTime }];

          for (const s of split) {
            for (let p = 0; p < (interval.requiredPersonnel || 1); p++) {
              slotsToCreate.push({
                weekPlanId,
                date: day,
                startTime: s.startTime,
                endTime: s.endTime,
              });
            }
          }
        }
      }
    }

    if (slotsToCreate.length > 0) {
      await this.prisma.scheduleSlot.createMany({
        data: slotsToCreate.map((s) => ({
          weekPlanId: s.weekPlanId,
          date: s.date,
          startTime: s.startTime,
          endTime: s.endTime,
          status: 'UNASSIGNED' as const,
        })),
      });
    }

    return slotsToCreate.length;
  }

  /**
   * Get all 7 days of the week starting from weekStartDate.
   */
  private getWeekDays(weekStart: Date): Date[] {
    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      days.push(d);
    }
    return days;
  }

  /**
   * Split an interval into sub-intervals based on maxHours.
   * E.g., 08:00-12:00 with maxHours=1 → [08:00-09:00, 09:00-10:00, 10:00-11:00, 11:00-12:00]
   * E.g., 08:00-11:00 with maxHours=2 → [08:00-10:00, 10:00-11:00] (remainder)
   */
  splitInterval(
    startTime: string,
    endTime: string,
    maxHours: number,
  ): Array<{ startTime: string; endTime: string }> {
    const startMinutes = this.timeToMinutes(startTime);
    const endMinutes = this.timeToMinutes(endTime);
    const maxMinutes = maxHours * 60;

    if (endMinutes <= startMinutes) return [];

    const result: Array<{ startTime: string; endTime: string }> = [];
    let current = startMinutes;

    while (current < endMinutes) {
      const slotEnd = Math.min(current + maxMinutes, endMinutes);
      result.push({
        startTime: this.minutesToTime(current),
        endTime: this.minutesToTime(slotEnd),
      });
      current = slotEnd;
    }

    return result;
  }

  private timeToMinutes(time: string): number {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
  }

  private minutesToTime(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  }

  private dateToString(d: Date): string {
    return d.toISOString().split('T')[0];
  }
}
