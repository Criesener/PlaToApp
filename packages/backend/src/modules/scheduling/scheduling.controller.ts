import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { WeekPlanService } from './week-plan.service';
import { AutoAssignService } from './auto-assign.service';
import { ConflictService } from './conflict.service';
import { SuggestionService } from './suggestion.service';
import { InternalScheduleService } from './internal-schedule.service';
import { CreateWeekPlanDto } from './dto/create-week-plan.dto';
import { UpdateWeekPlanDto } from './dto/update-week-plan.dto';
import { AssignSlotDto } from './dto/assign-slot.dto';

@Controller('scheduling')
@UseGuards(JwtAuthGuard)
export class SchedulingController {
  constructor(
    private weekPlanService: WeekPlanService,
    private autoAssignService: AutoAssignService,
    private conflictService: ConflictService,
    private suggestionService: SuggestionService,
    private internalScheduleService: InternalScheduleService,
  ) {}

  // ─── Week Plans ──────────────────────────────────────────────

  @Get('week-plans')
  findAll(@Query('locationId') locationId: string) {
    return this.weekPlanService.findByLocation(locationId);
  }

  @Get('week-plans/:id')
  findOne(@Param('id') id: string) {
    return this.weekPlanService.findOne(id);
  }

  @Post('week-plans')
  create(@Body() dto: CreateWeekPlanDto) {
    return this.weekPlanService.create(dto);
  }

  @Patch('week-plans/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateWeekPlanDto,
    @Request() req: any,
  ) {
    return this.weekPlanService.update(id, dto, req.user.sub);
  }

  @Delete('week-plans/:id')
  remove(@Param('id') id: string) {
    return this.weekPlanService.remove(id);
  }

  @Post('week-plans/:id/regenerate')
  regenerate(@Param('id') id: string) {
    return this.weekPlanService.regenerateSlots(id);
  }

  // ─── Slot Assignment ─────────────────────────────────────────

  @Patch('slots/:id/assign')
  assignSlot(
    @Param('id') slotId: string,
    @Body() dto: AssignSlotDto,
    @Request() req: any,
  ) {
    return this.weekPlanService.assignSlot(slotId, dto.employeeId, req.user.sub);
  }

  @Get('slots/:id')
  getSlot(@Param('id') slotId: string) {
    return this.weekPlanService.getSlot(slotId);
  }

  // ─── Auto-Assignment ─────────────────────────────────────────

  @Post('week-plans/:id/auto-assign')
  autoAssign(@Param('id') weekPlanId: string, @Request() req: any) {
    return this.autoAssignService.autoAssign(weekPlanId, req.user.sub);
  }

  // ─── Conflict Detection ──────────────────────────────────────

  @Get('week-plans/:id/conflicts')
  detectConflicts(@Param('id') weekPlanId: string) {
    return this.conflictService.detectConflicts(weekPlanId);
  }

  // ─── Employee Suggestions ────────────────────────────────────

  @Post('slots/:id/suggest')
  suggestSelf(@Param('id') slotId: string, @Request() req: any) {
    return this.suggestionService.suggestSelf(slotId, req.user.sub);
  }

  @Patch('suggestions/:id/approve')
  approveSuggestion(
    @Param('id') suggestionId: string,
    @Body('isApproved') isApproved: boolean,
    @Request() req: any,
  ) {
    return this.suggestionService.approveSuggestion(
      suggestionId,
      isApproved,
      req.user.sub,
    );
  }

  @Get('week-plans/:id/suggestions')
  getSuggestions(@Param('id') weekPlanId: string) {
    return this.suggestionService.getByWeekPlan(weekPlanId);
  }

  // ─── Internal Schedule View ─────────────────────────────────

  @Get('internal/:locationId')
  getInternalSchedule(
    @Param('locationId') locationId: string,
    @CurrentUser('sub') userId: string,
    @Query('weekStartDate') weekStartDate?: string,
  ) {
    return this.internalScheduleService.getInternalSchedule(
      locationId,
      userId,
      weekStartDate,
    );
  }

  @Get('internal/:locationId/weeks')
  listReleasedWeeks(
    @Param('locationId') locationId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.internalScheduleService.listReleasedWeeks(locationId, userId);
  }
}
