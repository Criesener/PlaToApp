import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';

@Injectable()
export class BusinessService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.business.findMany({
      include: {
        locations: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findByUser(userId: string) {
    const roles = await this.prisma.userBusinessRole.findMany({
      where: { userId },
      include: {
        business: {
          include: {
            locations: { select: { id: true, name: true } },
          },
        },
      },
    });
    return roles.map((r) => ({ ...r.business, role: r.role }));
  }

  async findOne(id: string) {
    const business = await this.prisma.business.findUnique({
      where: { id },
      include: {
        locations: { select: { id: true, name: true } },
        userRoles: {
          include: {
            user: {
              select: { id: true, email: true, firstName: true, lastName: true },
            },
          },
        },
      },
    });
    if (!business) throw new NotFoundException('Business not found');
    return business;
  }

  async create(dto: CreateBusinessDto) {
    return this.prisma.business.create({
      data: {
        name: dto.name,
        crossBusinessVisibility: dto.crossBusinessVisibility ?? false,
      },
      include: {
        locations: { select: { id: true, name: true } },
      },
    });
  }

  async update(id: string, dto: UpdateBusinessDto) {
    await this.findOne(id);
    return this.prisma.business.update({
      where: { id },
      data: dto,
      include: {
        locations: { select: { id: true, name: true } },
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.business.delete({ where: { id } });
    return { message: 'Business deleted' };
  }

  async assignAdmin(businessId: string, userId: string) {
    await this.findOne(businessId); // verify business exists
    const existing = await this.prisma.userBusinessRole.findUnique({
      where: { userId_businessId: { userId, businessId } },
    });
    if (existing) return existing;
    return this.prisma.userBusinessRole.create({
      data: { userId, businessId, role: 'BUSINESS_ADMIN' },
    });
  }

  async removeAdmin(businessId: string, userId: string) {
    await this.prisma.userBusinessRole.deleteMany({
      where: { userId, businessId },
    });
    return { message: 'Role removed' };
  }

  async getAdmins(businessId: string) {
    return this.prisma.userBusinessRole.findMany({
      where: { businessId },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
    });
  }
}
