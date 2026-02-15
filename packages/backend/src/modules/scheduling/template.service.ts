import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from './activity.service';

@Injectable()
export class TemplateService {
  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
  ) {}

  async listByLocation(locationId: string) {
    return this.prisma.planTemplate.findMany({
      where: { locationId },
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        _count: { select: { slots: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createFromPlan(weekPlanId: string, name: string, userId: string) {
    // Load the plan with slots
    const plan = await this.prisma.weekPlan.findUnique({
      where: { id: weekPlanId },
      include: {
        slots: {
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        },
      },
    });
    if (!plan) throw new NotFoundException('Week plan not found');

    // Create the template
    const template = await this.prisma.planTemplate.create({
      data: {
        locationId: plan.locationId,
        name,
        createdById: userId,
      },
    });

    // Convert slots to template slots (relative to day of week)
    const counters = new Map<string, number>();
    for (const slot of plan.slots) {
      const dayOfWeek = new Date(slot.date).getDay();
      const baseKey = `${dayOfWeek}-${slot.startTime}-${slot.endTime}`;
      const idx = counters.get(baseKey) ?? 0;
      counters.set(baseKey, idx + 1);

      await this.prisma.planTemplateSlot.create({
        data: {
          templateId: template.id,
          dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          slotIndex: idx,
          employeeId: slot.assignedEmployeeId,
        },
      });
    }

    // Log activity
    await this.activityService.log(weekPlanId, 'TEMPLATE_SAVED', userId, {
      templateName: name,
    });

    return this.prisma.planTemplate.findUnique({
      where: { id: template.id },
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        _count: { select: { slots: true } },
      },
    });
  }

  async applyToPlan(templateId: string, weekPlanId: string, userId: string) {
    const template = await this.prisma.planTemplate.findUnique({
      where: { id: templateId },
      include: {
        slots: {
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }, { slotIndex: 'asc' }],
        },
      },
    });
    if (!template) throw new NotFoundException('Template not found');

    const plan = await this.prisma.weekPlan.findUnique({
      where: { id: weekPlanId },
    });
    if (!plan) throw new NotFoundException('Week plan not found');

    // Build assignment map from template: "dayOfWeek-startTime-endTime-index" → employeeId
    const templateAssignments = new Map<string, string>();
    for (const tSlot of template.slots) {
      if (!tSlot.employeeId) continue;
      const key = `${tSlot.dayOfWeek}-${tSlot.startTime}-${tSlot.endTime}-${tSlot.slotIndex}`;
      templateAssignments.set(key, tSlot.employeeId);
    }

    // Load plan slots and match
    const planSlots = await this.prisma.scheduleSlot.findMany({
      where: { weekPlanId },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });

    const counters = new Map<string, number>();
    let applied = 0;
    for (const slot of planSlots) {
      const dayOfWeek = new Date(slot.date).getDay();
      const baseKey = `${dayOfWeek}-${slot.startTime}-${slot.endTime}`;
      const idx = counters.get(baseKey) ?? 0;
      counters.set(baseKey, idx + 1);

      const employeeId = templateAssignments.get(`${baseKey}-${idx}`);
      if (employeeId) {
        await this.prisma.scheduleSlot.update({
          where: { id: slot.id },
          data: {
            assignedEmployeeId: employeeId,
            status: 'ASSIGNED',
          },
        });
        applied++;
      }
    }

    // Update plan modification tracking
    await this.prisma.weekPlan.update({
      where: { id: weekPlanId },
      data: {
        lastModifiedAt: new Date(),
        lastModifiedById: userId,
      },
    });

    // Log activity
    await this.activityService.log(weekPlanId, 'TEMPLATE_APPLIED', userId, {
      templateName: template.name,
      applied,
    });

    return { applied };
  }

  async remove(templateId: string) {
    const template = await this.prisma.planTemplate.findUnique({
      where: { id: templateId },
    });
    if (!template) throw new NotFoundException('Template not found');

    await this.prisma.planTemplate.delete({ where: { id: templateId } });
    return { message: 'Template deleted' };
  }
}
