import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards } from '@nestjs/common';
import { LocationService } from './location.service';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { CreateOperatingIntervalDto } from './dto/create-operating-interval.dto';
import { CreateExceptionDto } from './dto/create-exception.dto';
import { AssignLocationRoleDto } from './dto/assign-role.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('locations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class LocationController {
  constructor(private locationService: LocationService) {}

  @Get()
  findAll(@CurrentUser() user: any, @Query('businessId') businessId?: string) {
    if (businessId) {
      return this.locationService.findByBusiness(businessId);
    }
    if (user.isSuperAdmin) {
      // SuperAdmin sees all — could return all, but for now return by user
      return this.locationService.findByUser(user.id);
    }
    return this.locationService.findByUser(user.id);
  }

  @Get(':locationId')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
    { role: 'EMPLOYEE', context: 'location', paramKey: 'locationId' },
  )
  findOne(@Param('locationId') locationId: string) {
    return this.locationService.findOne(locationId);
  }

  @Post()
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'BUSINESS_ADMIN', context: 'business', paramKey: 'businessId' },
  )
  create(@Body() dto: CreateLocationDto) {
    return this.locationService.create(dto);
  }

  @Patch(':locationId')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  update(@Param('locationId') locationId: string, @Body() dto: UpdateLocationDto) {
    return this.locationService.update(locationId, dto);
  }

  @Delete(':locationId')
  @Roles({ role: 'SUPER_ADMIN' })
  remove(@Param('locationId') locationId: string) {
    return this.locationService.remove(locationId);
  }

  // --- Operating Intervals ---

  @Get(':locationId/intervals')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  getIntervals(@Param('locationId') locationId: string) {
    return this.locationService.getOperatingIntervals(locationId);
  }

  @Post(':locationId/intervals')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  addInterval(@Param('locationId') locationId: string, @Body() dto: CreateOperatingIntervalDto) {
    return this.locationService.addOperatingInterval(locationId, dto);
  }

  @Delete('intervals/:intervalId')
  removeInterval(@Param('intervalId') intervalId: string) {
    return this.locationService.removeOperatingInterval(intervalId);
  }

  // --- Exceptions ---

  @Get(':locationId/exceptions')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  getExceptions(@Param('locationId') locationId: string) {
    return this.locationService.getExceptions(locationId);
  }

  @Post(':locationId/exceptions')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  addException(@Param('locationId') locationId: string, @Body() dto: CreateExceptionDto) {
    return this.locationService.addException(locationId, dto);
  }

  @Delete('exceptions/:exceptionId')
  removeException(@Param('exceptionId') exceptionId: string) {
    return this.locationService.removeException(exceptionId);
  }

  // --- Roles ---

  @Get(':locationId/roles')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  getRoles(@Param('locationId') locationId: string) {
    return this.locationService.getRoles(locationId);
  }

  @Post(':locationId/roles')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  assignRole(@Param('locationId') locationId: string, @Body() dto: AssignLocationRoleDto) {
    return this.locationService.assignRole(locationId, dto.userId, dto.role);
  }

  @Delete(':locationId/roles/:userId/:role')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'LOCATION_ADMIN', context: 'location', paramKey: 'locationId' },
  )
  removeRole(
    @Param('locationId') locationId: string,
    @Param('userId') userId: string,
    @Param('role') role: string,
  ) {
    return this.locationService.removeRole(locationId, userId, role);
  }
}
