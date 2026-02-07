import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards } from '@nestjs/common';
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

// ─── Absence Types (scoped to location) ────────────────────────

@Controller('locations/:locationId/absence-types')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AbsenceTypeController {
  constructor(private absenceService: AbsenceService) {}

  @Get()
  @Roles({ role: 'SUPER_ADMIN' })
  findAll(@Param('locationId') locationId: string) {
    return this.absenceService.getAbsenceTypes(locationId);
  }

  @Post()
  @Roles({ role: 'SUPER_ADMIN' })
  create(@Param('locationId') locationId: string, @Body() dto: CreateAbsenceTypeDto) {
    return this.absenceService.createAbsenceType(locationId, dto);
  }

  @Patch(':typeId')
  @Roles({ role: 'SUPER_ADMIN' })
  update(@Param('typeId') typeId: string, @Body() dto: UpdateAbsenceTypeDto) {
    return this.absenceService.updateAbsenceType(typeId, dto);
  }

  @Delete(':typeId')
  @Roles({ role: 'SUPER_ADMIN' })
  remove(@Param('typeId') typeId: string) {
    return this.absenceService.removeAbsenceType(typeId);
  }
}

// ─── Absences ──────────────────────────────────────────────────

@Controller('absences')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AbsenceController {
  constructor(private absenceService: AbsenceService) {}

  @Get()
  @Roles({ role: 'SUPER_ADMIN' })
  findAll(
    @Query('employeeId') employeeId?: string,
    @Query('locationId') locationId?: string,
  ) {
    if (employeeId) {
      return this.absenceService.getAbsencesByEmployee(employeeId);
    }
    if (locationId) {
      return this.absenceService.getAbsencesByLocation(locationId);
    }
    return [];
  }

  @Post()
  @Roles({ role: 'SUPER_ADMIN' })
  create(@Body() dto: CreateAbsenceDto) {
    return this.absenceService.createAbsence(dto);
  }

  @Patch(':absenceId')
  @Roles({ role: 'SUPER_ADMIN' })
  update(@Param('absenceId') absenceId: string, @Body() dto: UpdateAbsenceDto) {
    return this.absenceService.updateAbsence(absenceId, dto);
  }

  @Delete(':absenceId')
  @Roles({ role: 'SUPER_ADMIN' })
  remove(@Param('absenceId') absenceId: string) {
    return this.absenceService.removeAbsence(absenceId);
  }
}

// ─── Vacations ─────────────────────────────────────────────────

@Controller('vacations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class VacationController {
  constructor(private absenceService: AbsenceService) {}

  @Get()
  @Roles({ role: 'SUPER_ADMIN' })
  findAll(@Query('employeeId') employeeId?: string) {
    if (employeeId) {
      return this.absenceService.getVacationsByEmployee(employeeId);
    }
    return [];
  }

  @Post()
  @Roles({ role: 'SUPER_ADMIN' })
  create(@Body() dto: CreateVacationDto) {
    return this.absenceService.createVacation(dto);
  }

  @Patch(':vacationId')
  @Roles({ role: 'SUPER_ADMIN' })
  update(@Param('vacationId') vacationId: string, @Body() dto: UpdateVacationDto) {
    return this.absenceService.updateVacation(vacationId, dto);
  }

  @Delete(':vacationId')
  @Roles({ role: 'SUPER_ADMIN' })
  remove(@Param('vacationId') vacationId: string) {
    return this.absenceService.removeVacation(vacationId);
  }
}
