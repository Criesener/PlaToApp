import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards, ForbiddenException } from '@nestjs/common';
import { AbsenceService } from './absence.service';
import { CreateAbsenceTypeDto } from './dto/create-absence-type.dto';
import { UpdateAbsenceTypeDto } from './dto/update-absence-type.dto';
import { CreateAbsenceDto } from './dto/create-absence.dto';
import { UpdateAbsenceDto } from './dto/update-absence.dto';
import { CreateVacationDto } from './dto/create-vacation.dto';
import { UpdateVacationDto } from './dto/update-vacation.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

// ─── Absence Types (scoped to location) ────────────────────────

@Controller('locations/:locationId/absence-types')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AbsenceTypeController {
  constructor(private absenceService: AbsenceService) {}

  @Get()
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  findAll(@Param('locationId') locationId: string) {
    return this.absenceService.getAbsenceTypes(locationId);
  }

  @Post()
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  create(@Param('locationId') locationId: string, @Body() dto: CreateAbsenceTypeDto) {
    return this.absenceService.createAbsenceType(locationId, dto);
  }

  @Patch(':typeId')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  update(@Param('typeId') typeId: string, @Body() dto: UpdateAbsenceTypeDto) {
    return this.absenceService.updateAbsenceType(typeId, dto);
  }

  @Delete(':typeId')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  remove(@Param('typeId') typeId: string) {
    return this.absenceService.removeAbsenceType(typeId);
  }
}

// ─── Absences ──────────────────────────────────────────────────

@Controller('absences')
@UseGuards(JwtAuthGuard)
export class AbsenceController {
  constructor(
    private absenceService: AbsenceService,
    private prisma: PrismaService,
  ) {}

  /** Get the locationIds this user administers */
  private async getAdminLocationIds(userId: string): Promise<string[]> {
    const roles = await this.prisma.userLocationRole.findMany({
      where: { userId, role: 'LOCATION_ADMIN' },
      select: { locationId: true },
    });
    return roles.map((r) => r.locationId);
  }

  /** Assert user is location admin for at least one of the employee's locations */
  private async assertEmployeeAccess(userId: string, employeeId: string): Promise<void> {
    const locIds = await this.getAdminLocationIds(userId);
    const match = await this.prisma.employeeLocationAssignment.findFirst({
      where: { employeeId, locationId: { in: locIds } },
    });
    if (!match) throw new ForbiddenException('Not authorized for this employee');
  }

  @Get()
  async findAll(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query('locationId') locationId?: string,
  ) {
    if (!user.isSuperAdmin) {
      if (locationId) {
        const role = await this.prisma.userLocationRole.findFirst({
          where: { userId: user.id, locationId, role: 'LOCATION_ADMIN' },
        });
        if (!role) throw new ForbiddenException('Not a location admin for this location');
      } else if (employeeId) {
        await this.assertEmployeeAccess(user.id, employeeId);
      } else {
        throw new ForbiddenException('Location admins must filter by locationId or employeeId');
      }
    }

    if (employeeId) {
      return this.absenceService.getAbsencesByEmployee(employeeId);
    }
    if (locationId) {
      return this.absenceService.getAbsencesByLocation(locationId);
    }
    return [];
  }

  @Post()
  async create(
    @CurrentUser() user: any,
    @Body() dto: CreateAbsenceDto,
  ) {
    if (!user.isSuperAdmin) {
      await this.assertEmployeeAccess(user.id, dto.employeeId);
    }
    return this.absenceService.createAbsence(dto);
  }

  @Patch(':absenceId')
  async update(
    @CurrentUser() user: any,
    @Param('absenceId') absenceId: string,
    @Body() dto: UpdateAbsenceDto,
  ) {
    if (!user.isSuperAdmin) {
      const absence = await this.prisma.absence.findUnique({ where: { id: absenceId } });
      if (absence) await this.assertEmployeeAccess(user.id, absence.employeeId);
    }
    return this.absenceService.updateAbsence(absenceId, dto);
  }

  @Delete(':absenceId')
  async remove(
    @CurrentUser() user: any,
    @Param('absenceId') absenceId: string,
  ) {
    if (!user.isSuperAdmin) {
      const absence = await this.prisma.absence.findUnique({ where: { id: absenceId } });
      if (absence) await this.assertEmployeeAccess(user.id, absence.employeeId);
    }
    return this.absenceService.removeAbsence(absenceId);
  }
}

// ─── Vacations ─────────────────────────────────────────────────

@Controller('vacations')
@UseGuards(JwtAuthGuard)
export class VacationController {
  constructor(
    private absenceService: AbsenceService,
    private prisma: PrismaService,
  ) {}

  /** Get the locationIds this user administers */
  private async getAdminLocationIds(userId: string): Promise<string[]> {
    const roles = await this.prisma.userLocationRole.findMany({
      where: { userId, role: 'LOCATION_ADMIN' },
      select: { locationId: true },
    });
    return roles.map((r) => r.locationId);
  }

  /** Assert user is location admin for at least one of the employee's locations */
  private async assertEmployeeAccess(userId: string, employeeId: string): Promise<void> {
    const locIds = await this.getAdminLocationIds(userId);
    const match = await this.prisma.employeeLocationAssignment.findFirst({
      where: { employeeId, locationId: { in: locIds } },
    });
    if (!match) throw new ForbiddenException('Not authorized for this employee');
  }

  @Get()
  async findAll(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
  ) {
    if (!user.isSuperAdmin) {
      if (!employeeId) throw new ForbiddenException('Location admins must filter by employeeId');
      await this.assertEmployeeAccess(user.id, employeeId);
    }

    if (employeeId) {
      return this.absenceService.getVacationsByEmployee(employeeId);
    }
    return [];
  }

  @Post()
  async create(
    @CurrentUser() user: any,
    @Body() dto: CreateVacationDto,
  ) {
    if (!user.isSuperAdmin) {
      await this.assertEmployeeAccess(user.id, dto.employeeId);
    }
    return this.absenceService.createVacation(dto);
  }

  @Patch(':vacationId')
  async update(
    @CurrentUser() user: any,
    @Param('vacationId') vacationId: string,
    @Body() dto: UpdateVacationDto,
  ) {
    if (!user.isSuperAdmin) {
      const vacation = await this.prisma.vacation.findUnique({ where: { id: vacationId } });
      if (vacation) await this.assertEmployeeAccess(user.id, vacation.employeeId);
    }
    return this.absenceService.updateVacation(vacationId, dto);
  }

  @Delete(':vacationId')
  async remove(
    @CurrentUser() user: any,
    @Param('vacationId') vacationId: string,
  ) {
    if (!user.isSuperAdmin) {
      const vacation = await this.prisma.vacation.findUnique({ where: { id: vacationId } });
      if (vacation) await this.assertEmployeeAccess(user.id, vacation.employeeId);
    }
    return this.absenceService.removeVacation(vacationId);
  }
}
