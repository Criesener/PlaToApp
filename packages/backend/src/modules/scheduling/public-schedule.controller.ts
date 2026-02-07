import { Controller, Get, Param, Query } from '@nestjs/common';
import { PublicScheduleService } from './public-schedule.service';

@Controller('public/schedule')
export class PublicScheduleController {
  constructor(private publicScheduleService: PublicScheduleService) {}

  @Get('locations')
  listPublicLocations() {
    return this.publicScheduleService.listPublicLocations();
  }

  @Get('locations/:locationId')
  getPublicSchedule(
    @Param('locationId') locationId: string,
    @Query('weekStartDate') weekStartDate?: string,
  ) {
    return this.publicScheduleService.getPublicSchedule(
      locationId,
      weekStartDate,
    );
  }
}
