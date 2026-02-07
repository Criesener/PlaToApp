import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async log(
    tableName: string,
    recordId: string,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    userId: string | null,
    previousData: any,
    newData: any,
  ) {
    return this.prisma.auditLog.create({
      data: {
        tableName,
        recordId,
        action,
        userId,
        previousData,
        newData,
      },
    });
  }

  async getByRecord(tableName: string, recordId: string) {
    return this.prisma.auditLog.findMany({
      where: { tableName, recordId },
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getByTable(tableName: string, limit = 50) {
    return this.prisma.auditLog.findMany({
      where: { tableName },
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}
