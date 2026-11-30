import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards, ForbiddenException } from '@nestjs/common';
import { EmployeeService } from './employee.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { CreateAvailabilityDto } from './dto/create-availability.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

@Controller('employees')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EmployeeController {
  constructor(
    private employeeService: EmployeeService,
    private prisma: PrismaService,
  ) {}

  /** Get the locationIds this user administers (empty for non-admins) */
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
    @Query('locationId') locationId?: string,
  ) {
    if (user.isSuperAdmin) {
      if (locationId) return this.employeeService.findByLocation(locationId);
      return this.employeeService.findAll();
    }
    if (!locationId) throw new ForbiddenException('Location admins must filter by locationId');
    const role = await this.prisma.userLocationRole.findFirst({
      where: { userId: user.id, locationId, role: 'LOCATION_ADMIN' },
    });
    if (!role) throw new ForbiddenException('Not a location admin for this location');
    return this.employeeService.findByLocation(locationId);
  }

  @Get(':employeeId')
  async findOne(
    @CurrentUser() user: any,
    @Param('employeeId') employeeId: string,
  ) {
    if (!user.isSuperAdmin) await this.assertEmployeeAccess(user.id, employeeId);
    return this.employeeService.findOne(employeeId);
  }

  @Post()
  @Roles({ role: 'SUPER_ADMIN' })
  create(@Body() dto: CreateEmployeeDto) {
    return this.employeeService.create(dto);
  }

  @Patch(':employeeId')
  async update(
    @CurrentUser() user: any,
    @Param('employeeId') employeeId: string,
    @Body() dto: UpdateEmployeeDto,
  ) {
    if (!user.isSuperAdmin) await this.assertEmployeeAccess(user.id, employeeId);
    return this.employeeService.update(employeeId, dto);
  }

  @Delete(':employeeId')
  @Roles({ role: 'SUPER_ADMIN' })
  remove(@Param('employeeId') employeeId: string) {
    return this.employeeService.remove(employeeId);
  }

  // ─── Location Assignments ─────────────────────────────────────

  @Post(':employeeId/locations/:locationId')
  async assignLocation(
    @CurrentUser() user: any,
    @Param('employeeId') employeeId: string,
    @Param('locationId') locationId: string,
  ) {
    if (!user.isSuperAdmin) {
      const role = await this.prisma.userLocationRole.findFirst({
        where: { userId: user.id, locationId, role: 'LOCATION_ADMIN' },
      });
      if (!role) throw new ForbiddenException('Not a location admin for this location');
    }
    return this.employeeService.assignLocation(employeeId, locationId);
  }

  @Patch(':employeeId/locations/:locationId')
  async updateAssignmentHours(
    @CurrentUser() user: any,
    @Param('employeeId') employeeId: string,
    @Param('locationId') locationId: string,
    @Body() body: { maxDeployableHours: number | null },
  ) {
    if (!user.isSuperAdmin) {
      const role = await this.prisma.userLocationRole.findFirst({
        where: { userId: user.id, locationId, role: 'LOCATION_ADMIN' },
      });
      if (!role) throw new ForbiddenException('Not a location admin for this location');
    }
    return this.employeeService.updateAssignmentHours(employeeId, locationId, body.maxDeployableHours);
  }

  @Delete(':employeeId/locations/:locationId')
  async removeLocation(
    @CurrentUser() user: any,
    @Param('employeeId') employeeId: string,
    @Param('locationId') locationId: string,
  ) {
    if (!user.isSuperAdmin) {
      const role = await this.prisma.userLocationRole.findFirst({
        where: { userId: user.id, locationId, role: 'LOCATION_ADMIN' },
      });
      if (!role) throw new ForbiddenException('Not a location admin for this location');
    }
    return this.employeeService.removeLocation(employeeId, locationId);
  }

  // ─── Availability Intervals ───────────────────────────────────

  @Get(':employeeId/availabilities')
  async getAvailabilities(
    @CurrentUser() user: any,
    @Param('employeeId') employeeId: string,
  ) {
    if (!user.isSuperAdmin) await this.assertEmployeeAccess(user.id, employeeId);
    return this.employeeService.getAvailabilities(employeeId);
  }

  @Post(':employeeId/availabilities')
  async addAvailability(
    @CurrentUser() user: any,
    @Param('employeeId') employeeId: string,
    @Body() dto: CreateAvailabilityDto,
  ) {
    if (!user.isSuperAdmin) await this.assertEmployeeAccess(user.id, employeeId);
    return this.employeeService.addAvailability(employeeId, dto);
  }

  @Delete('availabilities/:availabilityId')
  async removeAvailability(
    @CurrentUser() user: any,
    @Param('availabilityId') availabilityId: string,
  ) {
    if (!user.isSuperAdmin) {
      const avail = await this.prisma.employeeAvailability.findUnique({
        where: { id: availabilityId },
      });
      if (avail) await this.assertEmployeeAccess(user.id, avail.employeeId);
    }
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
