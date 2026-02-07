import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { CreateOperatingIntervalDto } from './dto/create-operating-interval.dto';
import { CreateExceptionDto } from './dto/create-exception.dto';
import { LocationVisibility, WeekStartDay } from '@prisma/client';

@Injectable()
export class LocationService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.location.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async findByBusiness(businessId: string) {
    return this.prisma.location.findMany({
      where: { businessId },
      orderBy: { name: 'asc' },
    });
  }

  async findByUser(userId: string) {
    const locationRoles = await this.prisma.userLocationRole.findMany({
      where: { userId },
      include: {
        location: true,
      },
    });
    return locationRoles.map((lr) => ({ ...lr.location, role: lr.role }));
  }

  async findOne(id: string) {
    const location = await this.prisma.location.findUnique({
      where: { id },
      include: {
        operatingIntervals: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
        exceptions: {
          include: { intervals: true },
          orderBy: { date: 'asc' },
        },
      },
    });
    if (!location) throw new NotFoundException('Location not found');
    return location;
  }

  async create(dto: CreateLocationDto) {
    return this.prisma.location.create({
      data: {
        name: dto.name,
        address: dto.address,
        businessId: dto.businessId,
        visibility: (dto.visibility as LocationVisibility) ?? 'PRIVATE',
        maxDeploymentHoursPerDay: dto.maxDeploymentHoursPerDay,
        maxDeploymentsPerDay: dto.maxDeploymentsPerDay ?? 1,
        weekStartDay: (dto.weekStartDay as WeekStartDay) ?? 'MONDAY',
      },
    });
  }

  async update(id: string, dto: UpdateLocationDto) {
    await this.findOne(id);
    const data: any = { ...dto };
    if (dto.visibility) data.visibility = dto.visibility as LocationVisibility;
    if (dto.weekStartDay) data.weekStartDay = dto.weekStartDay as WeekStartDay;
    return this.prisma.location.update({
      where: { id },
      data,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.location.delete({ where: { id } });
    return { message: 'Location deleted' };
  }

  // --- Operating Intervals ---

  async getOperatingIntervals(locationId: string) {
    return this.prisma.locationOperatingInterval.findMany({
      where: { locationId },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  async addOperatingInterval(locationId: string, dto: CreateOperatingIntervalDto) {
    await this.findOne(locationId);
    return this.prisma.locationOperatingInterval.create({
      data: {
        locationId,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        requiredPersonnel: dto.requiredPersonnel ?? 1,
        isCritical: dto.isCritical ?? false,
      },
    });
  }

  async removeOperatingInterval(intervalId: string) {
    await this.prisma.locationOperatingInterval.delete({ where: { id: intervalId } });
    return { message: 'Interval deleted' };
  }

  // --- Exceptions ---

  async getExceptions(locationId: string) {
    return this.prisma.locationException.findMany({
      where: { locationId },
      include: { intervals: true },
      orderBy: { date: 'asc' },
    });
  }

  async addException(locationId: string, dto: CreateExceptionDto) {
    await this.findOne(locationId);
    return this.prisma.locationException.create({
      data: {
        locationId,
        date: new Date(dto.date),
        isClosed: dto.isClosed,
        note: dto.note,
        intervals: dto.intervals
          ? {
              create: dto.intervals.map((i) => ({
                startTime: i.startTime,
                endTime: i.endTime,
                requiredPersonnel: i.requiredPersonnel ?? 1,
                isCritical: i.isCritical ?? false,
              })),
            }
          : undefined,
      },
      include: { intervals: true },
    });
  }

  async removeException(exceptionId: string) {
    await this.prisma.locationException.delete({ where: { id: exceptionId } });
    return { message: 'Exception deleted' };
  }

  async assignRole(locationId: string, userId: string, role: string) {
    await this.findOne(locationId); // verify location exists
    const existing = await this.prisma.userLocationRole.findUnique({
      where: { userId_locationId_role: { userId, locationId, role } },
    });
    if (existing) return existing;
    return this.prisma.userLocationRole.create({
      data: { userId, locationId, role },
    });
  }

  async removeRole(locationId: string, userId: string, role: string) {
    await this.prisma.userLocationRole.deleteMany({
      where: { userId, locationId, role },
    });
    return { message: 'Role removed' };
  }

  async getRoles(locationId: string) {
    return this.prisma.userLocationRole.findMany({
      where: { locationId },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
    });
  }
}
