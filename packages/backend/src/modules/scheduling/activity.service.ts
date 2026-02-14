import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ActivityService {
  constructor(private prisma: PrismaService) {}

  async log(
    weekPlanId: string,
    action: string,
    userId: string | null,
    details?: Record<string, any>,
  ) {
    return this.prisma.weekPlanActivity.create({
      data: {
        weekPlanId,
        action,
        userId,
        details: details ?? undefined,
      },
    });
  }

  async getByWeekPlan(weekPlanId: string) {
    return this.prisma.weekPlanActivity.findMany({
      where: { weekPlanId },
      include: {
        user: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
