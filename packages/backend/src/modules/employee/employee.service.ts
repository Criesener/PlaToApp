import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { CreateAvailabilityDto } from './dto/create-availability.dto';

@Injectable()
export class EmployeeService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.employee.findMany({
      include: {
        locationAssignments: {
          include: {
            location: {
              select: { id: true, name: true, business: { select: { name: true } } },
            },
          },
        },
        availabilities: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
  }

  async findByLocation(locationId: string) {
    const assignments = await this.prisma.employeeLocationAssignment.findMany({
      where: { locationId },
      include: {
        employee: {
          include: {
            locationAssignments: {
              include: {
                location: {
                  select: { id: true, name: true, business: { select: { name: true } } },
                },
              },
            },
            availabilities: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
          },
        },
      },
    });
    // Attach the per-location maxDeployableHours from the assignment to the employee
    return assignments.map((a) => ({
      ...a.employee,
      maxDeployableHours: a.maxDeployableHours ? Number(a.maxDeployableHours) : null,
    }));
  }

  async findOne(id: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      include: {
        locationAssignments: {
          include: {
            location: {
              select: { id: true, name: true, business: { select: { name: true } } },
            },
          },
        },
        availabilities: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
      },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    return employee;
  }

  async create(dto: CreateEmployeeDto) {
    const { locationIds, ...data } = dto;
    const employee = await this.prisma.employee.create({
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email || null,
        canSubstitute: data.canSubstitute ?? false,
        ...(locationIds && locationIds.length > 0
          ? {
              locationAssignments: {
                create: locationIds.map((locationId) => ({ locationId })),
              },
            }
          : {}),
      },
      include: {
        locationAssignments: {
          include: {
            location: {
              select: { id: true, name: true, business: { select: { name: true } } },
            },
          },
        },
      },
    });
    return employee;
  }

  async update(id: string, dto: UpdateEmployeeDto) {
    await this.findOne(id);
    return this.prisma.employee.update({
      where: { id },
      data: {
        ...(dto.firstName !== undefined && { firstName: dto.firstName }),
        ...(dto.lastName !== undefined && { lastName: dto.lastName }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.canSubstitute !== undefined && { canSubstitute: dto.canSubstitute }),
      },
      include: {
        locationAssignments: {
          include: {
            location: {
              select: { id: true, name: true, business: { select: { name: true } } },
            },
          },
        },
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.employee.delete({ where: { id } });
    return { message: 'Employee deleted' };
  }

  // ─── Location Assignments ─────────────────────────────────────

  async assignLocation(employeeId: string, locationId: string) {
    await this.findOne(employeeId);
    const location = await this.prisma.location.findUnique({ where: { id: locationId } });
    if (!location) throw new NotFoundException('Location not found');

    const existing = await this.prisma.employeeLocationAssignment.findUnique({
      where: { employeeId_locationId: { employeeId, locationId } },
    });
    if (existing) return existing;

    return this.prisma.employeeLocationAssignment.create({
      data: { employeeId, locationId },
      include: {
        location: {
          select: { id: true, name: true, business: { select: { name: true } } },
        },
      },
    });
  }

  async removeLocation(employeeId: string, locationId: string) {
    await this.prisma.employeeLocationAssignment.deleteMany({
      where: { employeeId, locationId },
    });
    return { message: 'Location assignment removed' };
  }

  async updateAssignmentHours(employeeId: string, locationId: string, maxDeployableHours: number | null) {
    const assignment = await this.prisma.employeeLocationAssignment.findUnique({
      where: { employeeId_locationId: { employeeId, locationId } },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    return this.prisma.employeeLocationAssignment.update({
      where: { id: assignment.id },
      data: { maxDeployableHours },
      include: {
        location: {
          select: { id: true, name: true, business: { select: { name: true } } },
        },
      },
    });
  }

  // ─── Availability Intervals ───────────────────────────────────

  async getAvailabilities(employeeId: string) {
    await this.findOne(employeeId);
    return this.prisma.employeeAvailability.findMany({
      where: { employeeId },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  async addAvailability(employeeId: string, dto: CreateAvailabilityDto) {
    await this.findOne(employeeId);
    if (dto.startTime >= dto.endTime) {
      throw new BadRequestException('startTime must be before endTime');
    }
    const overlapping = await this.prisma.employeeAvailability.findFirst({
      where: {
        employeeId,
        dayOfWeek: dto.dayOfWeek,
        startTime: { lt: dto.endTime },
        endTime: { gt: dto.startTime },
      },
    });
    if (overlapping) {
      throw new BadRequestException(
        `Overlaps with existing availability: ${overlapping.startTime}-${overlapping.endTime}`,
      );
    }
    return this.prisma.employeeAvailability.create({
      data: {
        employeeId,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
      },
    });
  }

  async removeAvailability(availabilityId: string) {
    const av = await this.prisma.employeeAvailability.findUnique({
      where: { id: availabilityId },
    });
    if (!av) throw new NotFoundException('Availability not found');
    await this.prisma.employeeAvailability.delete({ where: { id: availabilityId } });
    return { message: 'Availability removed' };
  }

  // ─── Link to User Account ────────────────────────────────────

  async linkUser(employeeId: string, userId: string) {
    await this.findOne(employeeId);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const existingLink = await this.prisma.employee.findUnique({
      where: { userId },
    });
    if (existingLink && existingLink.id !== employeeId) {
      throw new BadRequestException('User is already linked to another employee');
    }

    return this.prisma.employee.update({
      where: { id: employeeId },
      data: { userId },
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
      },
    });
  }

  async unlinkUser(employeeId: string) {
    await this.findOne(employeeId);
    return this.prisma.employee.update({
      where: { id: employeeId },
      data: { userId: null },
    });
  }
}
