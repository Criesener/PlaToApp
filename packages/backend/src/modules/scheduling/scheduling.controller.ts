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
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { WeekPlanService } from './week-plan.service';
import { AutoAssignService } from './auto-assign.service';
import { ConflictService } from './conflict.service';
import { SuggestionService } from './suggestion.service';
import { InternalScheduleService } from './internal-schedule.service';
import { ActivityService } from './activity.service';
import { ExportService } from './export.service';
import { TemplateService } from './template.service';
import { MeetingService } from './meeting.service';
import { CreateWeekPlanDto } from './dto/create-week-plan.dto';
import { UpdateWeekPlanDto } from './dto/update-week-plan.dto';
import { CopyWeekPlanDto } from './dto/copy-week-plan.dto';
import { AssignSlotDto } from './dto/assign-slot.dto';
import { AcknowledgeConflictDto } from './dto/acknowledge-conflict.dto';
import { CreateTemplateDto } from './dto/create-template.dto';
import { ApplyTemplateDto } from './dto/apply-template.dto';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { UpdateMeetingDto } from './dto/update-meeting.dto';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

@Controller('scheduling')
@UseGuards(JwtAuthGuard)
export class SchedulingController {
  constructor(
    private prisma: PrismaService,
    private weekPlanService: WeekPlanService,
    private autoAssignService: AutoAssignService,
    private conflictService: ConflictService,
    private suggestionService: SuggestionService,
    private internalScheduleService: InternalScheduleService,
    private activityService: ActivityService,
    private exportService: ExportService,
    private templateService: TemplateService,
    private meetingService: MeetingService,
  ) {}

  // ─── Cross-Location Slots ──────────────────────────────────

  @Get('cross-location-slots')
  async getCrossLocationSlots(
    @Query('employeeIds') employeeIds: string,
    @Query('weekStart') weekStart: string,
    @Query('excludeLocationId') excludeLocationId: string,
  ) {
    if (!employeeIds || !weekStart) return [];
    const ids = employeeIds.split(',');
    const weekStartDate = new Date(weekStart);
    const weekEndDate = new Date(weekStart);
    weekEndDate.setDate(weekEndDate.getDate() + 6);

    const slots = await this.prisma.scheduleSlot.findMany({
      where: {
        assignedEmployeeId: { in: ids },
        date: { gte: weekStartDate, lte: weekEndDate },
        weekPlan: excludeLocationId
          ? { locationId: { not: excludeLocationId } }
          : undefined,
      },
      select: {
        id: true,
        date: true,
        startTime: true,
        endTime: true,
        assignedEmployeeId: true,
        status: true,
        weekPlan: {
          select: {
            location: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });

    return slots.map((s) => ({
      id: s.id,
      date: s.date,
      startTime: s.startTime,
      endTime: s.endTime,
      assignedEmployeeId: s.assignedEmployeeId,
      status: s.status,
      locationName: s.weekPlan.location.name,
      locationId: s.weekPlan.location.id,
    }));
  }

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
    return this.weekPlanService.update(id, dto, req.user.id);
  }

  @Delete('week-plans/:id')
  remove(@Param('id') id: string) {
    return this.weekPlanService.remove(id);
  }

  @Post('week-plans/copy')
  copyPlan(@Body() dto: CopyWeekPlanDto, @Request() req: any) {
    return this.weekPlanService.copyPlan(dto, req.user.id);
  }

  @Post('week-plans/:id/regenerate')
  regenerate(@Param('id') id: string) {
    return this.weekPlanService.regenerateSlots(id);
  }

  // ─── Activity Log ───────────────────────────────────────────

  @Get('week-plans/:id/activities')
  getActivities(@Param('id') weekPlanId: string) {
    return this.activityService.getByWeekPlan(weekPlanId);
  }

  // ─── Export ─────────────────────────────────────────────────

  @Get('week-plans/:id/export/pdf')
  async exportPdf(
    @Param('id') weekPlanId: string,
    @Query('includeBlockers') includeBlockers: string,
    @Res() res: Response,
  ) {
    const withBlockers = includeBlockers !== 'false';
    const { buffer, filename } = await this.exportService.generatePdf(weekPlanId, withBlockers);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @Get('week-plans/:id/export/excel')
  async exportExcel(
    @Param('id') weekPlanId: string,
    @Query('includeBlockers') includeBlockers: string,
    @Res() res: Response,
  ) {
    const withBlockers = includeBlockers !== 'false';
    const { buffer, filename } = await this.exportService.generateExcel(weekPlanId, withBlockers);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  // ─── Slot Assignment ─────────────────────────────────────────

  @Patch('slots/:id/assign')
  assignSlot(
    @Param('id') slotId: string,
    @Body() dto: AssignSlotDto,
    @Request() req: any,
  ) {
    return this.weekPlanService.assignSlot(slotId, dto.employeeId, req.user.id);
  }

  @Get('slots/:id')
  getSlot(@Param('id') slotId: string) {
    return this.weekPlanService.getSlot(slotId);
  }

  @Patch('slots/:id/acknowledge-conflict')
  acknowledgeConflict(
    @Param('id') slotId: string,
    @Body() dto: AcknowledgeConflictDto,
  ) {
    return this.weekPlanService.acknowledgeConflict(slotId, dto.acknowledge ?? true);
  }

  @Post('week-plans/:id/approve-day')
  approveDay(
    @Param('id') weekPlanId: string,
    @Body('date') date: string,
    @Request() req: any,
  ) {
    return this.weekPlanService.approveDaySlots(weekPlanId, date, req.user.id);
  }

  // ─── Auto-Assignment ─────────────────────────────────────────

  @Post('week-plans/:id/auto-assign')
  autoAssign(@Param('id') weekPlanId: string, @Request() req: any) {
    return this.autoAssignService.autoAssign(weekPlanId, req.user.id);
  }

  // ─── Conflict Detection ──────────────────────────────────────

  @Get('week-plans/:id/conflicts')
  detectConflicts(@Param('id') weekPlanId: string) {
    return this.conflictService.detectConflicts(weekPlanId);
  }

  @Post('check-absence-conflicts')
  async checkAbsenceConflicts(
    @Body()
    body: {
      employeeId: string;
      startDate: string;
      endDate: string;
      startTime?: string;
      endTime?: string;
    },
  ) {
    return this.conflictService.checkAbsenceConflicts(
      body.employeeId,
      body.startDate,
      body.endDate,
      body.startTime,
      body.endTime,
    );
  }

  // ─── Employee Suggestions ────────────────────────────────────

  @Post('slots/:id/suggest')
  suggestSelf(@Param('id') slotId: string, @Request() req: any) {
    return this.suggestionService.suggestSelf(slotId, req.user.id);
  }

  @Post('slots/:id/request-substitute')
  requestSubstitute(@Param('id') slotId: string, @Request() req: any) {
    return this.suggestionService.requestSubstitute(slotId, req.user.id);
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
      req.user.id,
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
    @CurrentUser('id') userId: string,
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
    @CurrentUser('id') userId: string,
  ) {
    return this.internalScheduleService.listReleasedWeeks(locationId, userId);
  }

  // ─── Self-Service Absence (for employees) ──────────────────

  @Get('absence-types/:locationId')
  async getAbsenceTypesForLocation(
    @Param('locationId') locationId: string,
    @CurrentUser('id') userId: string,
  ) {
    // Verify the user is assigned to this location
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    if (!employee) throw new ForbiddenException('No employee record linked');
    const assignment = await this.prisma.employeeLocationAssignment.findUnique({
      where: { employeeId_locationId: { employeeId: employee.id, locationId } },
    });
    if (!assignment) throw new ForbiddenException('Not assigned to this location');

    return this.prisma.absenceType.findMany({ where: { locationId }, orderBy: { name: 'asc' } });
  }

  @Post('self-absence')
  async createSelfAbsence(
    @CurrentUser('id') userId: string,
    @Body() body: {
      absenceTypeId: string;
      startDate: string;
      endDate: string;
      startTime?: string;
      endTime?: string;
      note?: string;
    },
  ) {
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    if (!employee) throw new ForbiddenException('No employee record linked');

    const absenceType = await this.prisma.absenceType.findUnique({
      where: { id: body.absenceTypeId },
    });
    if (!absenceType) throw new NotFoundException('Absence type not found');

    return this.prisma.absence.create({
      data: {
        employeeId: employee.id,
        absenceTypeId: body.absenceTypeId,
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate),
        startTime: body.startTime || null,
        endTime: body.endTime || null,
        note: body.note || null,
      },
      include: {
        absenceType: { select: { id: true, name: true, color: true } },
      },
    });
  }

  @Patch('self-absence/:id')
  async updateSelfAbsence(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() body: {
      absenceTypeId?: string;
      startDate?: string;
      endDate?: string;
      startTime?: string;
      endTime?: string;
      note?: string;
    },
  ) {
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    if (!employee) throw new ForbiddenException('No employee record linked');

    const absence = await this.prisma.absence.findUnique({ where: { id } });
    if (!absence) throw new NotFoundException('Absence not found');
    if (absence.employeeId !== employee.id) throw new ForbiddenException('Not your absence');

    return this.prisma.absence.update({
      where: { id },
      data: {
        ...(body.absenceTypeId !== undefined && { absenceTypeId: body.absenceTypeId }),
        ...(body.startDate !== undefined && { startDate: new Date(body.startDate) }),
        ...(body.endDate !== undefined && { endDate: new Date(body.endDate) }),
        ...(body.startTime !== undefined && { startTime: body.startTime || null }),
        ...(body.endTime !== undefined && { endTime: body.endTime || null }),
        ...(body.note !== undefined && { note: body.note || null }),
      },
      include: {
        absenceType: { select: { id: true, name: true, color: true } },
      },
    });
  }

  @Delete('self-absence/:id')
  async deleteSelfAbsence(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
  ) {
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    if (!employee) throw new ForbiddenException('No employee record linked');

    const absence = await this.prisma.absence.findUnique({ where: { id } });
    if (!absence) throw new NotFoundException('Absence not found');
    if (absence.employeeId !== employee.id) throw new ForbiddenException('Not your absence');

    await this.prisma.absence.delete({ where: { id } });
    return { message: 'Absence deleted' };
  }

  // ─── Self-Service My Data (for employees) ─────────────────

  @Get('my-employee')
  async getMyEmployee(@CurrentUser('id') userId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { userId },
      include: {
        locationAssignments: {
          include: { location: { select: { id: true, name: true } } },
        },
      },
    });
    if (!employee) throw new ForbiddenException('No employee record linked');
    return employee;
  }

  @Get('my-absences')
  async getMyAbsences(@CurrentUser('id') userId: string) {
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    if (!employee) throw new ForbiddenException('No employee record linked');

    return this.prisma.absence.findMany({
      where: { employeeId: employee.id },
      include: {
        absenceType: { select: { id: true, name: true, color: true } },
      },
      orderBy: { startDate: 'desc' },
    });
  }

  @Get('my-vacations')
  async getMyVacations(@CurrentUser('id') userId: string) {
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    if (!employee) throw new ForbiddenException('No employee record linked');

    return this.prisma.vacation.findMany({
      where: { employeeId: employee.id },
      orderBy: { startDate: 'desc' },
    });
  }

  @Post('self-vacation')
  async createSelfVacation(
    @CurrentUser('id') userId: string,
    @Body() body: {
      startDate: string;
      endDate: string;
      isHalfDayStart?: boolean;
      isHalfDayEnd?: boolean;
      note?: string;
    },
  ) {
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    if (!employee) throw new ForbiddenException('No employee record linked');

    return this.prisma.vacation.create({
      data: {
        employeeId: employee.id,
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate),
        isHalfDayStart: body.isHalfDayStart ?? false,
        isHalfDayEnd: body.isHalfDayEnd ?? false,
        note: body.note || null,
      },
    });
  }

  @Patch('self-vacation/:id')
  async updateSelfVacation(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() body: {
      startDate?: string;
      endDate?: string;
      isHalfDayStart?: boolean;
      isHalfDayEnd?: boolean;
      note?: string;
    },
  ) {
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    if (!employee) throw new ForbiddenException('No employee record linked');

    const vacation = await this.prisma.vacation.findUnique({ where: { id } });
    if (!vacation) throw new NotFoundException('Vacation not found');
    if (vacation.employeeId !== employee.id) throw new ForbiddenException('Not your vacation');

    return this.prisma.vacation.update({
      where: { id },
      data: {
        ...(body.startDate !== undefined && { startDate: new Date(body.startDate) }),
        ...(body.endDate !== undefined && { endDate: new Date(body.endDate) }),
        ...(body.isHalfDayStart !== undefined && { isHalfDayStart: body.isHalfDayStart }),
        ...(body.isHalfDayEnd !== undefined && { isHalfDayEnd: body.isHalfDayEnd }),
        ...(body.note !== undefined && { note: body.note || null }),
      },
    });
  }

  @Delete('self-vacation/:id')
  async deleteSelfVacation(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
  ) {
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    if (!employee) throw new ForbiddenException('No employee record linked');

    const vacation = await this.prisma.vacation.findUnique({ where: { id } });
    if (!vacation) throw new NotFoundException('Vacation not found');
    if (vacation.employeeId !== employee.id) throw new ForbiddenException('Not your vacation');

    await this.prisma.vacation.delete({ where: { id } });
    return { message: 'Vacation deleted' };
  }

  // ─── Plan Templates ────────────────────────────────────────────

  @Get('templates')
  listTemplates(@Query('locationId') locationId: string) {
    return this.templateService.listByLocation(locationId);
  }

  @Post('templates')
  createTemplate(@Body() dto: CreateTemplateDto, @Request() req: any) {
    return this.templateService.createFromPlan(dto.weekPlanId, dto.name, req.user.id);
  }

  @Post('week-plans/:id/apply-template')
  applyTemplate(
    @Param('id') weekPlanId: string,
    @Body() dto: ApplyTemplateDto,
    @Request() req: any,
  ) {
    return this.templateService.applyToPlan(dto.templateId, weekPlanId, req.user.id);
  }

  @Delete('templates/:id')
  deleteTemplate(@Param('id') templateId: string) {
    return this.templateService.remove(templateId);
  }

  // ─── Recurring Meetings ────────────────────────────────────────

  @Get('meetings')
  listMeetings() {
    return this.meetingService.findAll();
  }

  @Get('meetings/:id')
  getMeeting(@Param('id') id: string) {
    return this.meetingService.findOne(id);
  }

  @Post('meetings')
  createMeeting(@Body() dto: CreateMeetingDto, @Request() req: any) {
    return this.meetingService.create(dto, req.user.id);
  }

  @Patch('meetings/:id')
  updateMeeting(@Param('id') id: string, @Body() dto: UpdateMeetingDto) {
    return this.meetingService.update(id, dto);
  }

  @Delete('meetings/:id')
  deleteMeeting(@Param('id') id: string) {
    return this.meetingService.remove(id);
  }
}
