import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { SchedulingController } from './scheduling.controller';
import { WeekPlanService } from './week-plan.service';
import { SlotGeneratorService } from './slot-generator.service';
import { AutoAssignService } from './auto-assign.service';
import { ConflictService } from './conflict.service';
import { SuggestionService } from './suggestion.service';

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [SchedulingController],
  providers: [
    WeekPlanService,
    SlotGeneratorService,
    AutoAssignService,
    ConflictService,
    SuggestionService,
  ],
  exports: [WeekPlanService, ConflictService],
})
export class SchedulingModule {}
