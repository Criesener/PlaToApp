import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards } from '@nestjs/common';
import { EmployeeService } from './employee.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { CreateAvailabilityDto } from './dto/create-availability.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('employees')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EmployeeController {
  constructor(private employeeService: EmployeeService) {}

  @Get()
  @Roles({ role: 'SUPER_ADMIN' })
  findAll(@Query('locationId') locationId?: string) {
    if (locationId) {
      return this.employeeService.findByLocation(locationId);
    }
    return this.employeeService.findAll();
  }

  @Get(':employeeId')
  @Roles({ role: 'SUPER_ADMIN' })
  findOne(@Param('employeeId') employeeId: string) {
    return this.employeeService.findOne(employeeId);
  }

  @Post()
  @Roles({ role: 'SUPER_ADMIN' })
  create(@Body() dto: CreateEmployeeDto) {
    return this.employeeService.create(dto);
  }

  @Patch(':employeeId')
  @Roles({ role: 'SUPER_ADMIN' })
  update(@Param('employeeId') employeeId: string, @Body() dto: UpdateEmployeeDto) {
    return this.employeeService.update(employeeId, dto);
  }

  @Delete(':employeeId')
  @Roles({ role: 'SUPER_ADMIN' })
  remove(@Param('employeeId') employeeId: string) {
    return this.employeeService.remove(employeeId);
  }

  // ─── Location Assignments ─────────────────────────────────────

  @Post(':employeeId/locations/:locationId')
  @Roles({ role: 'SUPER_ADMIN' })
  assignLocation(
    @Param('employeeId') employeeId: string,
    @Param('locationId') locationId: string,
  ) {
    return this.employeeService.assignLocation(employeeId, locationId);
  }

  @Delete(':employeeId/locations/:locationId')
  @Roles({ role: 'SUPER_ADMIN' })
  removeLocation(
    @Param('employeeId') employeeId: string,
    @Param('locationId') locationId: string,
  ) {
    return this.employeeService.removeLocation(employeeId, locationId);
  }

  // ─── Availability Intervals ───────────────────────────────────

  @Get(':employeeId/availabilities')
  @Roles({ role: 'SUPER_ADMIN' })
  getAvailabilities(@Param('employeeId') employeeId: string) {
    return this.employeeService.getAvailabilities(employeeId);
  }

  @Post(':employeeId/availabilities')
  @Roles({ role: 'SUPER_ADMIN' })
  addAvailability(
    @Param('employeeId') employeeId: string,
    @Body() dto: CreateAvailabilityDto,
  ) {
    return this.employeeService.addAvailability(employeeId, dto);
  }

  @Delete('availabilities/:availabilityId')
  @Roles({ role: 'SUPER_ADMIN' })
  removeAvailability(@Param('availabilityId') availabilityId: string) {
    return this.employeeService.removeAvailability(availabilityId);
  }

  // ─── Link User Account ────────────────────────────────────────

  @Post(':employeeId/link-user/:userId')
  @Roles({ role: 'SUPER_ADMIN' })
  linkUser(
    @Param('employeeId') employeeId: string,
    @Param('userId') userId: string,
  ) {
    return this.employeeService.linkUser(employeeId, userId);
  }

  @Delete(':employeeId/link-user')
  @Roles({ role: 'SUPER_ADMIN' })
  unlinkUser(@Param('employeeId') employeeId: string) {
    return this.employeeService.unlinkUser(employeeId);
  }
}
