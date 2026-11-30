import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { UpdateMeetingDto } from './dto/update-meeting.dto';

export interface MeetingTimeBlock {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  recurrenceWeeks: number;
  anchorDate: Date;
}

/**
 * Check whether a meeting with a given recurrence pattern occurs on a specific date.
 * Uses day-based difference from anchor date for reliable modular arithmetic.
 */
export function meetingOccursOnDate(
  meeting: { dayOfWeek: number; recurrenceWeeks: number; anchorDate: Date },
  slotDate: string,
): boolean {
  const d = new Date(slotDate + 'T00:00:00');
  if (d.getDay() !== meeting.dayOfWeek) return false;
  if (meeting.recurrenceWeeks === 1) return true; // weekly = always matches

  const msPerDay = 24 * 60 * 60 * 1000;
  const anchor = new Date(new Date(meeting.anchorDate).toISOString().slice(0, 10) + 'T00:00:00');
  const diffDays = Math.round((d.getTime() - anchor.getTime()) / msPerDay);
  // diffDays must be a multiple of 7 (same weekday guarantees this) and
  // the number of weeks must align with the recurrence cadence
  const diffWeeks = diffDays / 7;
  return Number.isInteger(diffWeeks) && ((diffWeeks % meeting.recurrenceWeeks) + meeting.recurrenceWeeks) % meeting.recurrenceWeeks === 0;
}

@Injectable()
export class MeetingService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.recurringMeeting.findMany({
      include: {
        participants: {
          include: {
            employee: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        },
        createdBy: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  async findOne(id: string) {
    const meeting = await this.prisma.recurringMeeting.findUnique({
      where: { id },
      include: {
        participants: {
          include: {
            employee: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        },
        createdBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    if (!meeting) throw new NotFoundException('Meeting not found');
    return meeting;
  }

  async create(dto: CreateMeetingDto, userId: string) {
    const meeting = await this.prisma.recurringMeeting.create({
      data: {
        name: dto.name,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        recurrenceWeeks: dto.recurrenceWeeks ?? 1,
        anchorDate: dto.anchorDate ? new Date(dto.anchorDate) : new Date(),
        createdById: userId,
        participants: {
          create: dto.participantIds.map((employeeId) => ({ employeeId })),
        },
      },
    });
    return this.findOne(meeting.id);
  }

  async update(id: string, dto: UpdateMeetingDto) {
    const meeting = await this.prisma.recurringMeeting.findUnique({ where: { id } });
    if (!meeting) throw new NotFoundException('Meeting not found');

    // Update basic fields
    const data: any = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.dayOfWeek !== undefined) data.dayOfWeek = dto.dayOfWeek;
    if (dto.startTime !== undefined) data.startTime = dto.startTime;
    if (dto.endTime !== undefined) data.endTime = dto.endTime;
    if (dto.recurrenceWeeks !== undefined) data.recurrenceWeeks = dto.recurrenceWeeks;
    if (dto.anchorDate !== undefined) data.anchorDate = new Date(dto.anchorDate);
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    await this.prisma.recurringMeeting.update({ where: { id }, data });

    // Update participants if provided
    if (dto.participantIds !== undefined) {
      await this.prisma.recurringMeetingParticipant.deleteMany({ where: { meetingId: id } });
      if (dto.participantIds.length > 0) {
        await this.prisma.recurringMeetingParticipant.createMany({
          data: dto.participantIds.map((employeeId) => ({ meetingId: id, employeeId })),
        });
      }
    }

    return this.findOne(id);
  }

  async remove(id: string) {
    const meeting = await this.prisma.recurringMeeting.findUnique({ where: { id } });
    if (!meeting) throw new NotFoundException('Meeting not found');
    await this.prisma.recurringMeeting.delete({ where: { id } });
    return { message: 'Meeting deleted' };
  }

  /**
   * Build a map of employeeId → MeetingTimeBlock[] for use in auto-assign.
   * Only returns active meetings.
   */
  async getEmployeeMeetings(employeeIds: string[]): Promise<Map<string, MeetingTimeBlock[]>> {
    const participants = await this.prisma.recurringMeetingParticipant.findMany({
      where: {
        employeeId: { in: employeeIds },
        meeting: { isActive: true },
      },
      include: {
        meeting: {
          select: { dayOfWeek: true, startTime: true, endTime: true, recurrenceWeeks: true, anchorDate: true },
        },
      },
    });

    const map = new Map<string, MeetingTimeBlock[]>();
    for (const p of participants) {
      if (!map.has(p.employeeId)) map.set(p.employeeId, []);
      map.get(p.employeeId)!.push({
        dayOfWeek: p.meeting.dayOfWeek,
        startTime: p.meeting.startTime,
        endTime: p.meeting.endTime,
        recurrenceWeeks: p.meeting.recurrenceWeeks,
        anchorDate: p.meeting.anchorDate,
      });
    }
    return map;
  }
}
