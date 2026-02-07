import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAbsenceTypeDto } from './dto/create-absence-type.dto';
import { UpdateAbsenceTypeDto } from './dto/update-absence-type.dto';
import { CreateAbsenceDto } from './dto/create-absence.dto';
import { UpdateAbsenceDto } from './dto/update-absence.dto';
import { CreateVacationDto } from './dto/create-vacation.dto';
import { UpdateVacationDto } from './dto/update-vacation.dto';

@Injectable()
export class AbsenceService {
  constructor(private prisma: PrismaService) {}

  // ─── Absence Types ────────────────────────────────────────────

  async getAbsenceTypes(locationId: string) {
    return this.prisma.absenceType.findMany({
      where: { locationId },
      orderBy: { name: 'asc' },
    });
  }

  async createAbsenceType(locationId: string, dto: CreateAbsenceTypeDto) {
    return this.prisma.absenceType.create({
      data: {
        locationId,
        name: dto.name,
        color: dto.color ?? '#6B7280',
        isDefault: dto.isDefault ?? false,
      },
    });
  }

  async updateAbsenceType(id: string, dto: UpdateAbsenceTypeDto) {
    const type = await this.prisma.absenceType.findUnique({ where: { id } });
    if (!type) throw new NotFoundException('Absence type not found');
    return this.prisma.absenceType.update({
      where: { id },
      data: dto,
    });
  }

  async removeAbsenceType(id: string) {
    const type = await this.prisma.absenceType.findUnique({ where: { id } });
    if (!type) throw new NotFoundException('Absence type not found');
    await this.prisma.absenceType.delete({ where: { id } });
    return { message: 'Absence type deleted' };
  }

  // ─── Absences ─────────────────────────────────────────────────

  async getAbsencesByEmployee(employeeId: string) {
    return this.prisma.absence.findMany({
      where: { employeeId },
      include: {
        absenceType: { select: { id: true, name: true, color: true } },
      },
      orderBy: { startDate: 'desc' },
    });
  }

  async getAbsencesByLocation(locationId: string) {
    // Get all employees assigned to this location and their absences
    const assignments = await this.prisma.employeeLocationAssignment.findMany({
      where: { locationId },
      select: { employeeId: true },
    });
    const employeeIds = assignments.map((a) => a.employeeId);

    return this.prisma.absence.findMany({
      where: { employeeId: { in: employeeIds } },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true } },
        absenceType: { select: { id: true, name: true, color: true } },
      },
      orderBy: { startDate: 'desc' },
    });
  }

  async createAbsence(dto: CreateAbsenceDto) {
    const employee = await this.prisma.employee.findUnique({ where: { id: dto.employeeId } });
    if (!employee) throw new NotFoundException('Employee not found');

    const absenceType = await this.prisma.absenceType.findUnique({ where: { id: dto.absenceTypeId } });
    if (!absenceType) throw new NotFoundException('Absence type not found');

    return this.prisma.absence.create({
      data: {
        employeeId: dto.employeeId,
        absenceTypeId: dto.absenceTypeId,
        startDate: new Date(dto.startDate),
        startTime: dto.startTime ?? null,
        endDate: new Date(dto.endDate),
        endTime: dto.endTime ?? null,
        isHalfDay: dto.isHalfDay ?? false,
        note: dto.note ?? null,
      },
      include: {
        absenceType: { select: { id: true, name: true, color: true } },
        employee: { select: { id: true, firstName: true, lastName: true } },
      },
    });
  }

  async updateAbsence(id: string, dto: UpdateAbsenceDto) {
    const absence = await this.prisma.absence.findUnique({ where: { id } });
    if (!absence) throw new NotFoundException('Absence not found');

    return this.prisma.absence.update({
      where: { id },
      data: {
        ...(dto.absenceTypeId !== undefined && { absenceTypeId: dto.absenceTypeId }),
        ...(dto.startDate !== undefined && { startDate: new Date(dto.startDate) }),
        ...(dto.startTime !== undefined && { startTime: dto.startTime }),
        ...(dto.endDate !== undefined && { endDate: new Date(dto.endDate) }),
        ...(dto.endTime !== undefined && { endTime: dto.endTime }),
        ...(dto.isHalfDay !== undefined && { isHalfDay: dto.isHalfDay }),
        ...(dto.note !== undefined && { note: dto.note }),
      },
      include: {
        absenceType: { select: { id: true, name: true, color: true } },
      },
    });
  }

  async removeAbsence(id: string) {
    const absence = await this.prisma.absence.findUnique({ where: { id } });
    if (!absence) throw new NotFoundException('Absence not found');
    await this.prisma.absence.delete({ where: { id } });
    return { message: 'Absence deleted' };
  }

  // ─── Vacations ────────────────────────────────────────────────

  async getVacationsByEmployee(employeeId: string) {
    return this.prisma.vacation.findMany({
      where: { employeeId },
      orderBy: { startDate: 'desc' },
    });
  }

  async createVacation(dto: CreateVacationDto) {
    const employee = await this.prisma.employee.findUnique({ where: { id: dto.employeeId } });
    if (!employee) throw new NotFoundException('Employee not found');

    return this.prisma.vacation.create({
      data: {
        employeeId: dto.employeeId,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        isHalfDayStart: dto.isHalfDayStart ?? false,
        isHalfDayEnd: dto.isHalfDayEnd ?? false,
        note: dto.note ?? null,
      },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true } },
      },
    });
  }

  async updateVacation(id: string, dto: UpdateVacationDto) {
    const vacation = await this.prisma.vacation.findUnique({ where: { id } });
    if (!vacation) throw new NotFoundException('Vacation not found');

    return this.prisma.vacation.update({
      where: { id },
      data: {
        ...(dto.startDate !== undefined && { startDate: new Date(dto.startDate) }),
        ...(dto.endDate !== undefined && { endDate: new Date(dto.endDate) }),
        ...(dto.isHalfDayStart !== undefined && { isHalfDayStart: dto.isHalfDayStart }),
        ...(dto.isHalfDayEnd !== undefined && { isHalfDayEnd: dto.isHalfDayEnd }),
        ...(dto.note !== undefined && { note: dto.note }),
      },
    });
  }

  async removeVacation(id: string) {
    const vacation = await this.prisma.vacation.findUnique({ where: { id } });
    if (!vacation) throw new NotFoundException('Vacation not found');
    await this.prisma.vacation.delete({ where: { id } });
    return { message: 'Vacation deleted' };
  }
}
