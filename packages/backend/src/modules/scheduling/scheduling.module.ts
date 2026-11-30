import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { SchedulingController } from './scheduling.controller';
import { PublicScheduleController } from './public-schedule.controller';
import { WeekPlanService } from './week-plan.service';
import { SlotGeneratorService } from './slot-generator.service';
import { AutoAssignService } from './auto-assign.service';
import { ConflictService } from './conflict.service';
import { SuggestionService } from './suggestion.service';
import { PublicScheduleService } from './public-schedule.service';
import { InternalScheduleService } from './internal-schedule.service';
import { ActivityService } from './activity.service';
import { ExportService } from './export.service';
import { TemplateService } from './template.service';
import { MeetingService } from './meeting.service';

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [SchedulingController, PublicScheduleController],
  providers: [
    WeekPlanService,
    SlotGeneratorService,
    AutoAssignService,
    ConflictService,
    SuggestionService,
    PublicScheduleService,
    InternalScheduleService,
    ActivityService,
    ExportService,
    TemplateService,
    MeetingService,
  ],
  exports: [WeekPlanService, ConflictService, MeetingService],
})
export class SchedulingModule {}
