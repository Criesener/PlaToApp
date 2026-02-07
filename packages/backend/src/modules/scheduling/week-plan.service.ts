import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SlotGeneratorService } from './slot-generator.service';
import { CreateWeekPlanDto } from './dto/create-week-plan.dto';
import { UpdateWeekPlanDto } from './dto/update-week-plan.dto';
import { SlotStatus } from '@prisma/client';

const SLOT_INCLUDE = {
  assignedEmployee: {
    select: { id: true, firstName: true, lastName: true },
  },
  suggestions: {
    include: {
      employee: {
        select: { id: true, firstName: true, lastName: true },
      },
    },
    orderBy: { createdAt: 'desc' as const },
  },
};

const WEEK_PLAN_INCLUDE = {
  location: { select: { id: true, name: true } },
  releasedBy: { select: { id: true, firstName: true, lastName: true } },
  lastModifiedBy: { select: { id: true, firstName: true, lastName: true } },
  slots: {
    include: SLOT_INCLUDE,
    orderBy: [{ date: 'asc' as const }, { startTime: 'asc' as const }],
  },
};

@Injectable()
export class WeekPlanService {
  constructor(
    private prisma: PrismaService,
    private slotGenerator: SlotGeneratorService,
  ) {}

  async findByLocation(locationId: string) {
    return this.prisma.weekPlan.findMany({
      where: { locationId },
      include: WEEK_PLAN_INCLUDE,
      orderBy: { weekStartDate: 'desc' },
    });
  }

  async findOne(id: string) {
    const plan = await this.prisma.weekPlan.findUnique({
      where: { id },
      include: WEEK_PLAN_INCLUDE,
    });
    if (!plan) throw new NotFoundException('Week plan not found');
    return plan;
  }

  async create(dto: CreateWeekPlanDto) {
    // Check location exists
    const location = await this.prisma.location.findUnique({
      where: { id: dto.locationId },
    });
    if (!location) throw new NotFoundException('Location not found');

    // Check for duplicate
    const weekStart = new Date(dto.weekStartDate);
    const existing = await this.prisma.weekPlan.findUnique({
      where: {
        locationId_weekStartDate: {
          locationId: dto.locationId,
          weekStartDate: weekStart,
        },
      },
    });
    if (existing) {
      throw new ConflictException(
        'A week plan already exists for this location and week',
      );
    }

    // Create plan
    const plan = await this.prisma.weekPlan.create({
      data: {
        locationId: dto.locationId,
        weekStartDate: weekStart,
      },
    });

    // Generate slots
    await this.slotGenerator.generateSlots(plan.id, dto.locationId, weekStart);

    // Return full plan with slots
    return this.findOne(plan.id);
  }

  async update(id: string, dto: UpdateWeekPlanDto, userId: string) {
    const plan = await this.findOne(id);

    const data: any = {};
    if (dto.isReleased !== undefined) {
      data.isReleased = dto.isReleased;
      if (dto.isReleased && !plan.isReleased) {
        data.releasedAt = new Date();
        data.releasedById = userId;
      }
    }
    if (dto.isPubliclyShared !== undefined) {
      data.isPubliclyShared = dto.isPubliclyShared;
    }

    data.lastModifiedAt = new Date();
    data.lastModifiedById = userId;

    await this.prisma.weekPlan.update({
      where: { id },
      data,
    });

    return this.findOne(id);
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.weekPlan.delete({ where: { id } });
    return { message: 'Week plan deleted' };
  }

  // ─── Slot Management ──────────────────────────────────────────

  async assignSlot(slotId: string, employeeId: string | null, userId: string) {
    const slot = await this.prisma.scheduleSlot.findUnique({
      where: { id: slotId },
      include: { weekPlan: true },
    });
    if (!slot) throw new NotFoundException('Slot not found');

    const status: SlotStatus = employeeId ? 'ASSIGNED' : 'UNASSIGNED';

    await this.prisma.scheduleSlot.update({
      where: { id: slotId },
      data: {
        assignedEmployeeId: employeeId,
        status,
      },
    });

    // Track modification on the week plan
    await this.prisma.weekPlan.update({
      where: { id: slot.weekPlanId },
      data: {
        lastModifiedAt: new Date(),
        lastModifiedById: userId,
      },
    });

    return this.prisma.scheduleSlot.findUnique({
      where: { id: slotId },
      include: SLOT_INCLUDE,
    });
  }

  async getSlot(slotId: string) {
    const slot = await this.prisma.scheduleSlot.findUnique({
      where: { id: slotId },
      include: SLOT_INCLUDE,
    });
    if (!slot) throw new NotFoundException('Slot not found');
    return slot;
  }

  /**
   * Regenerate all slots for a week plan (removes existing ones).
   */
  async regenerateSlots(weekPlanId: string) {
    const plan = await this.findOne(weekPlanId);

    // Delete existing slots
    await this.prisma.scheduleSlot.deleteMany({
      where: { weekPlanId },
    });

    // Regenerate
    await this.slotGenerator.generateSlots(
      weekPlanId,
      plan.locationId,
      new Date(plan.weekStartDate),
    );

    return this.findOne(weekPlanId);
  }
}
