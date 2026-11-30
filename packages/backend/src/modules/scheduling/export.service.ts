import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import PDFDocument from 'pdfkit';
import * as ExcelJS from 'exceljs';
import { meetingOccursOnDate } from './meeting.service';

const STATUS_LABELS: Record<string, string> = {
  ASSIGNED: 'Assigned',
  UNASSIGNED: 'Unassigned',
  AUTO_SUGGESTED: 'Auto-Suggested',
  SELF_SUGGESTED: 'Self-Suggested',
  CONFLICT: 'Conflict',
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_NAMES_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

// UDE color palette
const COLORS = {
  primary: '#1e5fcc',       // blue-600
  primaryDark: '#194db0',   // blue-700
  primaryLight: '#eef4fe',  // blue-50
  primaryMedium: '#d9e7fc', // blue-100
  accent: '#3050b0',        // indigo-600
  accentLight: '#eef2ff',   // indigo-50
  text: '#1e306a',          // indigo-900
  textLight: '#6585d6',     // indigo-400
  textMuted: '#93ade8',     // indigo-300
  white: '#FFFFFF',
  gray50: '#F9FAFB',
  gray100: '#F3F4F6',
  gray200: '#E5E7EB',
  gray300: '#D1D5DB',
  gray500: '#6B7280',
  gray700: '#374151',
  gray900: '#111827',
  green: '#059669',
  greenLight: '#ECFDF5',
  greenBg: '#D1FAE5',
  red: '#DC2626',
  redLight: '#FEF2F2',
  redBg: '#FECACA',
  amber: '#D97706',
  amberLight: '#FFFBEB',
  amberBg: '#FDE68A',
  blueBg: '#DBEAFE',
};

@Injectable()
export class ExportService {
  constructor(private prisma: PrismaService) {}

  private async loadPlanData(weekPlanId: string) {
    const plan = await this.prisma.weekPlan.findUnique({
      where: { id: weekPlanId },
      include: {
        location: {
          select: {
            id: true,
            name: true,
            address: true,
            business: { select: { name: true } },
          },
        },
        slots: {
          include: {
            assignedEmployee: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        },
      },
    });
    if (!plan) throw new NotFoundException('Week plan not found');
    return plan;
  }

  private getISOWeek(date: Date): number {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
    const jan4 = new Date(d.getFullYear(), 0, 4);
    return 1 + Math.round(((d.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
  }

  private dateToString(d: Date): string {
    return d.toISOString().slice(0, 10);
  }

  /**
   * Load all employees for the location with their blockers (absences, vacations, meetings)
   * that overlap with the given week.
   */
  private async loadEmployeeBlockers(locationId: string, weekStart: Date, weekEnd: Date) {
    // Get all employees assigned to this location (with availabilities)
    const employees = await this.prisma.employee.findMany({
      where: {
        locationAssignments: { some: { locationId } },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        availabilities: {
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        },
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });

    const employeeIds = employees.map((e) => e.id);

    // Load absences overlapping the week
    const absences = await this.prisma.absence.findMany({
      where: {
        employeeId: { in: employeeIds },
        startDate: { lte: weekEnd },
        endDate: { gte: weekStart },
      },
      include: {
        absenceType: { select: { name: true, color: true } },
      },
      orderBy: [{ startDate: 'asc' }],
    });

    // Load vacations overlapping the week
    const vacations = await this.prisma.vacation.findMany({
      where: {
        employeeId: { in: employeeIds },
        startDate: { lte: weekEnd },
        endDate: { gte: weekStart },
      },
      orderBy: [{ startDate: 'asc' }],
    });

    // Load active meetings with participants
    const meetingParticipants = await this.prisma.recurringMeetingParticipant.findMany({
      where: {
        employeeId: { in: employeeIds },
        meeting: { isActive: true },
      },
      include: {
        meeting: {
          select: {
            name: true,
            dayOfWeek: true,
            startTime: true,
            endTime: true,
            recurrenceWeeks: true,
            anchorDate: true,
          },
        },
      },
    });

    // Build week dates for meeting occurrence checks
    const weekDates: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      weekDates.push(d.toISOString().slice(0, 10));
    }

    // Build per-employee blocker list
    type Blocker = {
      type: 'vacation' | 'absence' | 'meeting';
      label: string;
      detail: string;
      color: string;
    };

    const formatDateDE = (d: Date) =>
      `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.`;

    // Build formatted availability strings per employee
    const DAY_SHORTS_DE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
    type AvailabilityLine = { day: string; times: string };

    const result: { employee: typeof employees[0]; blockers: Blocker[]; availability: AvailabilityLine[] }[] = [];

    for (const emp of employees) {
      const blockers: Blocker[] = [];

      // Vacations
      for (const v of vacations) {
        if (v.employeeId !== emp.id) continue;
        const start = formatDateDE(new Date(v.startDate));
        const end = formatDateDE(new Date(v.endDate));
        const halfDay = [];
        if (v.isHalfDayStart) halfDay.push('halber Tag Anfang');
        if (v.isHalfDayEnd) halfDay.push('halber Tag Ende');
        const detail = start === end ? start : `${start} – ${end}`;
        blockers.push({
          type: 'vacation',
          label: 'Urlaub',
          detail: halfDay.length > 0 ? `${detail} (${halfDay.join(', ')})` : detail,
          color: COLORS.primary,
        });
      }

      // Absences
      for (const ab of absences) {
        if (ab.employeeId !== emp.id) continue;
        const start = formatDateDE(new Date(ab.startDate));
        const end = formatDateDE(new Date(ab.endDate));
        let detail = start === end ? start : `${start} – ${end}`;
        if (ab.startTime && ab.endTime) {
          detail += ` ${ab.startTime}–${ab.endTime}`;
        }
        if (ab.note) detail += ` (${ab.note})`;
        blockers.push({
          type: 'absence',
          label: ab.absenceType.name,
          detail,
          color: ab.absenceType.color,
        });
      }

      // Meetings occurring this week
      for (const mp of meetingParticipants) {
        if (mp.employeeId !== emp.id) continue;
        const m = mp.meeting;
        // Check if the meeting occurs on any day this week
        const occurrenceDates = weekDates.filter((dateKey) =>
          meetingOccursOnDate(
            { dayOfWeek: m.dayOfWeek, recurrenceWeeks: m.recurrenceWeeks, anchorDate: m.anchorDate },
            dateKey,
          ),
        );
        if (occurrenceDates.length === 0) continue;

        const dayLabel = DAY_NAMES_SHORT[m.dayOfWeek];
        blockers.push({
          type: 'meeting',
          label: m.name,
          detail: `${dayLabel} ${m.startTime}–${m.endTime}`,
          color: '#7C3AED', // purple for meetings
        });
      }

      // Build availability lines grouped by day
      const availMap = new Map<number, string[]>();
      for (const av of emp.availabilities) {
        if (!availMap.has(av.dayOfWeek)) availMap.set(av.dayOfWeek, []);
        availMap.get(av.dayOfWeek)!.push(`${av.startTime}–${av.endTime}`);
      }
      const availability: AvailabilityLine[] = [];
      for (const [dow, times] of availMap) {
        availability.push({ day: DAY_SHORTS_DE[dow], times: times.join(', ') });
      }

      result.push({ employee: emp, blockers, availability });
    }

    return result;
  }

  async generatePdf(weekPlanId: string, includeBlockers = true): Promise<{ buffer: Buffer; filename: string }> {
    const plan = await this.loadPlanData(weekPlanId);

    const weekStart = new Date(plan.weekStartDate);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    const weekNum = this.getISOWeek(weekStart);
    const year = weekStart.getFullYear();
    const locationSlug = plan.location.name.replace(/[^a-zA-Z0-9äöüÄÖÜß]+/g, '-').replace(/-+$/, '');
    const filename = `KW${weekNum}-${year}-${locationSlug}.pdf`;

    const formatDate = (d: Date) =>
      `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getFullYear()}`;

    const formatDateShort = (d: Date) =>
      `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.`;

    // Group slots by date
    const slotsByDate = new Map<string, typeof plan.slots>();
    for (const slot of plan.slots) {
      const dateKey = slot.date.toISOString().slice(0, 10);
      if (!slotsByDate.has(dateKey)) slotsByDate.set(dateKey, []);
      slotsByDate.get(dateKey)!.push(slot);
    }

    // Collect unique time ranges across all days (sorted)
    const timeRangeSet = new Set<string>();
    for (const slot of plan.slots) {
      timeRangeSet.add(`${slot.startTime}-${slot.endTime}`);
    }
    const timeRanges = [...timeRangeSet].sort();

    // Build 7-day date keys for the week
    const weekDates: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      weekDates.push(d.toISOString().slice(0, 10));
    }

    // Filter to only days that have slots
    const activeDates = weekDates.filter(
      (dateKey) => slotsByDate.has(dateKey) && slotsByDate.get(dateKey)!.length > 0,
    );

    // If no active dates, use all weekdays (Mon-Fri)
    const displayDates = activeDates.length > 0 ? activeDates : weekDates.slice(0, 5);

    // Load employee blockers for page 2 (only if requested)
    const employeeBlockers = includeBlockers
      ? await this.loadEmployeeBlockers(plan.location.id, weekStart, weekEnd)
      : [];

    const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ layout: 'landscape', size: 'A4', margin: 30 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageW = doc.page.width;
      const pageH = doc.page.height;
      const margin = 30;
      const contentW = pageW - margin * 2;

      // === HEADER BAR ===
      const businessName = (plan.location as any).business?.name || '';
      const locationAddress = (plan.location as any).address || '';
      const headerH = 56;
      doc.rect(margin, margin, contentW, headerH).fill(COLORS.primary);

      // PlaTo logo text
      doc.fontSize(20).font('Helvetica-Bold').fillColor(COLORS.white);
      doc.text('PlaTo', margin + 16, margin + 10, { continued: false });

      // Business name + Location name
      doc.fontSize(13).font('Helvetica-Bold').fillColor(COLORS.white);
      doc.text(plan.location.name, margin + 90, margin + 6, { continued: false });
      doc.fontSize(9).font('Helvetica').fillColor('#bfcdf8');
      const subLine = [businessName, locationAddress].filter(Boolean).join(' · ');
      if (subLine) {
        doc.text(subLine, margin + 90, margin + 23, { continued: false });
      }

      // Week range on the right
      doc.fontSize(10).font('Helvetica').fillColor(COLORS.white);
      const weekRangeText = `${formatDate(weekStart)} – ${formatDate(weekEnd)}`;
      doc.text(weekRangeText, margin + contentW - 200, margin + 10, { width: 184, align: 'right' });

      // Released badge
      if (plan.isReleased) {
        doc.fontSize(8).font('Helvetica-Bold').fillColor('#D1FAE5');
        doc.text('FREIGEGEBEN', margin + contentW - 200, margin + 28, { width: 184, align: 'right' });
      }

      // === STATS BAR ===
      const statsY = margin + headerH + 8;
      const totalSlots = plan.slots.length;
      const assignedSlots = plan.slots.filter((s) => s.assignedEmployee).length;
      const unassignedSlots = totalSlots - assignedSlots;
      const conflictSlots = plan.slots.filter((s) => s.status === 'CONFLICT').length;

      // Stats row background
      doc.rect(margin, statsY, contentW, 22).fill(COLORS.primaryLight);

      doc.fontSize(8).font('Helvetica');
      const statItems = [
        { label: 'Gesamt', value: `${totalSlots} Schichten`, color: COLORS.text },
        { label: 'Besetzt', value: `${assignedSlots}`, color: COLORS.green },
        { label: 'Offen', value: `${unassignedSlots}`, color: unassignedSlots > 0 ? COLORS.amber : COLORS.green },
      ];
      if (conflictSlots > 0) {
        statItems.push({ label: 'Konflikte', value: `${conflictSlots}`, color: COLORS.red });
      }

      let statX = margin + 12;
      for (const stat of statItems) {
        doc.fillColor(COLORS.textLight).text(stat.label + ':', statX, statsY + 6, { continued: false });
        const labelW = doc.widthOfString(stat.label + ':');
        doc.fillColor(stat.color).font('Helvetica-Bold').text(stat.value, statX + labelW + 4, statsY + 6, { continued: false });
        const valueW = doc.widthOfString(stat.value);
        doc.font('Helvetica');
        statX += labelW + valueW + 24;
      }

      // === GRID ===
      const gridTop = statsY + 36;
      const timeColW = 70; // width of the time column on the left
      const numDays = displayDates.length;
      const dayColW = (contentW - timeColW) / numDays;
      const rowH = 28;
      const dayHeaderH = 36;

      // Day column headers
      for (let i = 0; i < numDays; i++) {
        const dateKey = displayDates[i];
        const date = new Date(dateKey + 'T00:00:00');
        const dayName = DAY_NAMES_SHORT[date.getDay()];
        const dateStr = formatDateShort(date);
        const x = margin + timeColW + i * dayColW;

        // Header background
        doc.rect(x, gridTop, dayColW, dayHeaderH).fill(COLORS.accent);
        doc.rect(x, gridTop, dayColW, dayHeaderH).stroke(COLORS.primaryDark);

        // Day name
        doc.fontSize(11).font('Helvetica-Bold').fillColor(COLORS.white);
        doc.text(dayName, x, gridTop + 5, { width: dayColW, align: 'center' });

        // Date
        doc.fontSize(8).font('Helvetica').fillColor('#bfcdf8');
        doc.text(dateStr, x, gridTop + 21, { width: dayColW, align: 'center' });
      }

      // Time column header
      doc.rect(margin, gridTop, timeColW, dayHeaderH).fill(COLORS.primaryDark);
      doc.rect(margin, gridTop, timeColW, dayHeaderH).stroke(COLORS.primaryDark);
      doc.fontSize(9).font('Helvetica-Bold').fillColor(COLORS.white);
      doc.text('Uhrzeit', margin, gridTop + 12, { width: timeColW, align: 'center' });

      // Grid rows - one per time range
      let y = gridTop + dayHeaderH;
      for (let rowIdx = 0; rowIdx < timeRanges.length; rowIdx++) {
        const tr = timeRanges[rowIdx];
        const [startTime, endTime] = tr.split('-');

        // Check if we need a new page
        if (y + rowH > pageH - margin - 30) {
          doc.addPage();
          y = margin;

          // Repeat day headers on new page
          for (let i = 0; i < numDays; i++) {
            const dateKey = displayDates[i];
            const date = new Date(dateKey + 'T00:00:00');
            const dayName = DAY_NAMES_SHORT[date.getDay()];
            const dateStr = formatDateShort(date);
            const x = margin + timeColW + i * dayColW;

            doc.rect(x, y, dayColW, dayHeaderH).fill(COLORS.accent);
            doc.rect(x, y, dayColW, dayHeaderH).stroke(COLORS.primaryDark);

            doc.fontSize(11).font('Helvetica-Bold').fillColor(COLORS.white);
            doc.text(dayName, x, y + 5, { width: dayColW, align: 'center' });
            doc.fontSize(8).font('Helvetica').fillColor('#bfcdf8');
            doc.text(dateStr, x, y + 21, { width: dayColW, align: 'center' });
          }

          doc.rect(margin, y, timeColW, dayHeaderH).fill(COLORS.primaryDark);
          doc.rect(margin, y, timeColW, dayHeaderH).stroke(COLORS.primaryDark);
          doc.fontSize(9).font('Helvetica-Bold').fillColor(COLORS.white);
          doc.text('Uhrzeit', margin, y + 12, { width: timeColW, align: 'center' });

          y += dayHeaderH;
        }

        const rowBg = rowIdx % 2 === 0 ? COLORS.white : COLORS.gray50;

        // Time cell
        doc.rect(margin, y, timeColW, rowH).fill(COLORS.primaryLight);
        doc.rect(margin, y, timeColW, rowH).stroke(COLORS.primaryMedium);
        doc.fontSize(8).font('Helvetica-Bold').fillColor(COLORS.text);
        const timeTxtH = doc.currentLineHeight();
        doc.text(`${startTime} – ${endTime}`, margin + 4, y + (rowH - timeTxtH) / 2, { width: timeColW - 8, align: 'center' });

        // Day cells
        for (let i = 0; i < numDays; i++) {
          const dateKey = displayDates[i];
          const x = margin + timeColW + i * dayColW;
          const daySlots = slotsByDate.get(dateKey) || [];
          const matchingSlots = daySlots.filter(
            (s) => s.startTime === startTime && s.endTime === endTime,
          );

          // Cell background
          doc.rect(x, y, dayColW, rowH).fill(rowBg);
          doc.rect(x, y, dayColW, rowH).stroke(COLORS.gray200);

          if (matchingSlots.length === 0) {
            // No slot for this day/time — draw subtle dash
            doc.fontSize(8).font('Helvetica').fillColor(COLORS.gray300);
            const dashH = doc.currentLineHeight();
            doc.text('—', x, y + (rowH - dashH) / 2, { width: dayColW, align: 'center' });
            continue;
          }

          // Render slot(s) - could be multiple for requiredPersonnel > 1
          const cellPadding = 3;
          const slotH = matchingSlots.length > 1
            ? Math.min((rowH - cellPadding * 2) / matchingSlots.length, 12)
            : rowH - cellPadding * 2;

          for (let si = 0; si < matchingSlots.length; si++) {
            const slot = matchingSlots[si];
            const slotY = y + cellPadding + si * slotH;
            const slotX = x + cellPadding;
            const slotW = dayColW - cellPadding * 2;

            if (slot.assignedEmployee) {
              // Assigned - colored chip
              // Acknowledged conflicts → amber, unacknowledged conflicts → red
              const isAcknowledgedConflict = slot.status === 'CONFLICT' && slot.conflictAcknowledged;
              const isUnacknowledgedConflict = slot.status === 'CONFLICT' && !slot.conflictAcknowledged;
              const chipColor = isUnacknowledgedConflict ? COLORS.redBg
                : isAcknowledgedConflict ? COLORS.amberBg
                : slot.status === 'AUTO_SUGGESTED' ? COLORS.blueBg
                : slot.status === 'SELF_SUGGESTED' ? COLORS.amberBg
                : COLORS.greenBg;
              const chipText = isUnacknowledgedConflict ? COLORS.red
                : isAcknowledgedConflict ? COLORS.amber
                : slot.status === 'AUTO_SUGGESTED' ? COLORS.primary
                : slot.status === 'SELF_SUGGESTED' ? COLORS.amber
                : COLORS.green;

              // Rounded chip
              const chipH = Math.min(slotH, 18);
              const chipY = slotY + (slotH - chipH) / 2;
              doc.roundedRect(slotX, chipY, slotW, chipH, 3).fill(chipColor);

              const name = `${slot.assignedEmployee.firstName} ${slot.assignedEmployee.lastName}`;
              const fontSize = matchingSlots.length > 1 ? 6 : 7.5;
              doc.fontSize(fontSize).font('Helvetica-Bold').fillColor(chipText);
              const textH = doc.currentLineHeight();
              doc.text(name, slotX + 3, chipY + (chipH - textH) / 2, {
                width: slotW - 6,
                align: 'center',
                lineBreak: false,
              });
            } else {
              // Unassigned
              const chipH = Math.min(slotH, 18);
              const chipY = slotY + (slotH - chipH) / 2;
              doc.roundedRect(slotX, chipY, slotW, chipH, 3).fill(COLORS.gray100);
              doc.roundedRect(slotX, chipY, slotW, chipH, 3).stroke(COLORS.gray300);

              const fontSize = matchingSlots.length > 1 ? 6 : 7;
              doc.fontSize(fontSize).font('Helvetica').fillColor(COLORS.gray500);
              const textH = doc.currentLineHeight();
              doc.text('offen', slotX + 3, chipY + (chipH - textH) / 2, {
                width: slotW - 6,
                align: 'center',
                lineBreak: false,
              });
            }
          }
        }

        y += rowH;
      }

      // === FOOTER (page 1) ===
      const footerY = pageH - margin - 12;
      doc.fontSize(7).font('Helvetica').fillColor(COLORS.textMuted);
      doc.text(
        `PlaTo — Erstellt am ${formatDate(new Date())}`,
        margin, footerY,
        { width: contentW / 2 },
      );
      doc.text(
        `${plan.location.name} | ${formatDate(weekStart)} – ${formatDate(weekEnd)}`,
        margin + contentW / 2, footerY,
        { width: contentW / 2, align: 'right' },
      );

      // === PAGE 2: EMPLOYEE BLOCKERS (optional) ===
      if (includeBlockers && employeeBlockers.length > 0) {
        doc.addPage();

        // Header bar
        doc.rect(margin, margin, contentW, 40).fill(COLORS.primary);
        doc.fontSize(14).font('Helvetica-Bold').fillColor(COLORS.white);
        doc.text('Mitarbeiter \u2013 Abwesenheiten & Termine', margin + 16, margin + 12, { continued: false });
        doc.fontSize(9).font('Helvetica').fillColor('#bfcdf8');
        doc.text(
          `${plan.location.name}  \u00B7  ${formatDate(weekStart)} \u2013 ${formatDate(weekEnd)}`,
          margin + contentW - 260, margin + 15,
          { width: 244, align: 'right' },
        );

        // Table layout constants
        const nameColW = 120;
        const availColW = 160;
        const blockerColW = contentW - nameColW - availColW;
        const tableTop = margin + 52;
        const tableHeaderH = 26;
        const lineH = 20; // height per blocker line
        const rowPadding = 6; // vertical padding in each employee row

        // Draw table column headers
        const drawTableHeaders = (atY: number) => {
          doc.rect(margin, atY, nameColW, tableHeaderH).fill(COLORS.primaryDark);
          doc.rect(margin + nameColW, atY, blockerColW, tableHeaderH).fill(COLORS.primaryDark);
          doc.rect(margin + nameColW + blockerColW, atY, availColW, tableHeaderH).fill(COLORS.primaryDark);
          doc.fontSize(9).font('Helvetica-Bold').fillColor(COLORS.white);
          const hdrTxtH = doc.currentLineHeight();
          doc.text('Mitarbeiter', margin + 10, atY + (tableHeaderH - hdrTxtH) / 2, { lineBreak: false });
          doc.text('Abwesenheiten & Termine', margin + nameColW + 10, atY + (tableHeaderH - hdrTxtH) / 2, { lineBreak: false });
          doc.text('Verf\u00FCgbarkeit', margin + nameColW + blockerColW + 10, atY + (tableHeaderH - hdrTxtH) / 2, { lineBreak: false });
        };

        drawTableHeaders(tableTop);
        let ey = tableTop + tableHeaderH;

        for (let ei = 0; ei < employeeBlockers.length; ei++) {
          const { employee: emp, blockers, availability } = employeeBlockers[ei];
          const hasBlockers = blockers.length > 0;
          const blockerLines = hasBlockers ? blockers.length : 1;
          const availLines = availability.length > 0 ? availability.length : 1;
          const numLines = Math.max(blockerLines, availLines);
          const neededH = numLines * lineH + rowPadding;

          // Page break check
          if (ey + neededH > pageH - margin - 30) {
            doc.addPage();
            ey = margin;
            drawTableHeaders(ey);
            ey += tableHeaderH;
          }

          const rowBg = ei % 2 === 0 ? COLORS.white : COLORS.gray50;

          // Full row background (all columns)
          doc.rect(margin, ey, contentW, neededH).fill(rowBg);

          // Cell borders
          doc.rect(margin, ey, nameColW, neededH).stroke(COLORS.gray200);
          doc.rect(margin + nameColW, ey, blockerColW, neededH).stroke(COLORS.gray200);
          doc.rect(margin + nameColW + blockerColW, ey, availColW, neededH).stroke(COLORS.gray200);

          // Employee name — vertically centered
          doc.fontSize(9).font('Helvetica-Bold').fillColor(COLORS.text);
          const nameTxtH = doc.currentLineHeight();
          doc.text(`${emp.firstName} ${emp.lastName}`, margin + 10, ey + (neededH - nameTxtH) / 2, {
            width: nameColW - 20,
            lineBreak: false,
          });

          if (!hasBlockers) {
            // No blockers — centered "Keine Einträge"
            doc.fontSize(8).font('Helvetica').fillColor(COLORS.gray300);
            const noTxtH = doc.currentLineHeight();
            doc.text('Keine Eintr\u00E4ge', margin + nameColW + 10, ey + (neededH - noTxtH) / 2, { lineBreak: false });
          } else {
            // Draw each blocker line
            let by = ey + rowPadding / 2;
            for (const b of blockers) {
              const chipH = 14;
              const chipY = by + (lineH - chipH) / 2;

              // Type chip
              doc.fontSize(7).font('Helvetica-Bold');
              const chipTextW = doc.widthOfString(b.label);
              const chipW = chipTextW + 12;
              const chipBg = b.type === 'vacation' ? COLORS.blueBg
                : b.type === 'meeting' ? '#EDE9FE'
                : COLORS.gray200;
              const chipTextColor = b.type === 'vacation' ? COLORS.primary
                : b.type === 'meeting' ? '#7C3AED'
                : COLORS.gray700;

              doc.roundedRect(margin + nameColW + 10, chipY, chipW, chipH, 3).fill(chipBg);
              doc.fontSize(7).font('Helvetica-Bold').fillColor(chipTextColor);
              const chipTxtH = doc.currentLineHeight();
              doc.text(b.label, margin + nameColW + 10 + 6, chipY + (chipH - chipTxtH) / 2, { lineBreak: false });

              // Detail text — vertically aligned with chip center
              doc.fontSize(8).font('Helvetica').fillColor(COLORS.gray700);
              const detailTxtH = doc.currentLineHeight();
              doc.text(b.detail, margin + nameColW + 18 + chipW, chipY + (chipH - detailTxtH) / 2, {
                width: blockerColW - chipW - 36,
                lineBreak: false,
              });

              by += lineH;
            }
          }

          // Availability column
          const availX = margin + nameColW + blockerColW;
          if (availability.length === 0) {
            doc.fontSize(8).font('Helvetica').fillColor(COLORS.gray300);
            const noTxtH = doc.currentLineHeight();
            doc.text('Keine Verf\u00FCgbarkeit', availX + 10, ey + (neededH - noTxtH) / 2, { lineBreak: false });
          } else {
            let ay = ey + rowPadding / 2;
            for (const av of availability) {
              doc.fontSize(8).font('Helvetica-Bold').fillColor(COLORS.text);
              const dayTxtH = doc.currentLineHeight();
              const dayW = doc.widthOfString(av.day);
              doc.text(av.day, availX + 10, ay + (lineH - dayTxtH) / 2, { lineBreak: false });

              doc.fontSize(8).font('Helvetica').fillColor(COLORS.gray700);
              const timeTxtH = doc.currentLineHeight();
              doc.text(av.times, availX + 14 + dayW, ay + (lineH - timeTxtH) / 2, {
                width: availColW - dayW - 28,
                lineBreak: false,
              });

              ay += lineH;
            }
          }

          ey += neededH;
        }

        // Legend row
        ey += 16;
        if (ey + 24 > pageH - margin - 20) {
          doc.addPage();
          ey = margin;
        }
        const legendY = ey;
        const legendChipH = 14;
        doc.fontSize(8).font('Helvetica').fillColor(COLORS.textMuted);
        const legendLabelH = doc.currentLineHeight();
        doc.text('Legende:', margin, legendY + (legendChipH - legendLabelH) / 2, { lineBreak: false });

        const legendItems = [
          { label: 'Urlaub', bg: COLORS.blueBg, color: COLORS.primary },
          { label: 'Abwesenheit', bg: COLORS.gray200, color: COLORS.gray700 },
          { label: 'Termin', bg: '#EDE9FE', color: '#7C3AED' },
          { label: 'Verf\u00FCgbarkeit', bg: COLORS.greenBg, color: COLORS.green },
        ];
        let lx = margin + 60;
        for (const item of legendItems) {
          doc.fontSize(7).font('Helvetica-Bold');
          const tw = doc.widthOfString(item.label);
          const cw = tw + 12;
          doc.roundedRect(lx, legendY, cw, legendChipH, 3).fill(item.bg);
          doc.fontSize(7).font('Helvetica-Bold').fillColor(item.color);
          const ltH = doc.currentLineHeight();
          doc.text(item.label, lx + 6, legendY + (legendChipH - ltH) / 2, { lineBreak: false });
          lx += cw + 10;
        }

        // Footer (page 2)
        const footer2Y = pageH - margin - 12;
        doc.fontSize(7).font('Helvetica').fillColor(COLORS.textMuted);
        doc.text(
          `PlaTo \u2014 Erstellt am ${formatDate(new Date())}`,
          margin, footer2Y,
          { width: contentW / 2 },
        );
        doc.text(
          `${plan.location.name} | ${formatDate(weekStart)} \u2013 ${formatDate(weekEnd)}`,
          margin + contentW / 2, footer2Y,
          { width: contentW / 2, align: 'right' },
        );
      }

      doc.end();
    });

    return { buffer: pdfBuffer, filename };
  }

  async generateExcel(weekPlanId: string, includeBlockers = true): Promise<{ buffer: Buffer; filename: string }> {
    const plan = await this.loadPlanData(weekPlanId);

    const weekStart = new Date(plan.weekStartDate);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    const weekNum = this.getISOWeek(weekStart);
    const year = weekStart.getFullYear();
    const locationSlug = plan.location.name.replace(/[^a-zA-Z0-9äöüÄÖÜß]+/g, '-').replace(/-+$/, '');
    const filename = `KW${weekNum}-${year}-${locationSlug}.xlsx`;

    const formatDate = (d: Date) =>
      `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getFullYear()}`;
    const formatDateShort = (d: Date) =>
      `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.`;

    // Helper to convert hex color to ARGB
    const toArgb = (hex: string) => 'FF' + hex.replace('#', '');

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'PlaTo';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Wochenplan', {
      views: [{ showGridLines: false }],
    });

    // Group slots by date
    const slotsByDate = new Map<string, typeof plan.slots>();
    for (const slot of plan.slots) {
      const dateKey = slot.date.toISOString().slice(0, 10);
      if (!slotsByDate.has(dateKey)) slotsByDate.set(dateKey, []);
      slotsByDate.get(dateKey)!.push(slot);
    }

    // Collect unique time ranges across all days (sorted)
    const timeRangeSet = new Set<string>();
    for (const slot of plan.slots) {
      timeRangeSet.add(`${slot.startTime}-${slot.endTime}`);
    }
    const timeRanges = [...timeRangeSet].sort();

    // Build 7-day date keys for the week
    const weekDates: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      weekDates.push(d.toISOString().slice(0, 10));
    }

    // Filter to only days that have slots
    const activeDates = weekDates.filter(
      (dateKey) => slotsByDate.has(dateKey) && slotsByDate.get(dateKey)!.length > 0,
    );
    const displayDates = activeDates.length > 0 ? activeDates : weekDates.slice(0, 5);
    const numDays = displayDates.length;

    // Column setup: col 1 = time, col 2..numDays+1 = days
    sheet.getColumn(1).width = 16;
    for (let i = 0; i < numDays; i++) {
      sheet.getColumn(i + 2).width = 22;
    }

    const businessName = (plan.location as any).business?.name || '';
    const locationAddress = (plan.location as any).address || '';

    // Shared border/fill helpers
    const thinBorder: Partial<ExcelJS.Borders> = {
      top: { style: 'thin', color: { argb: toArgb(COLORS.gray200) } },
      bottom: { style: 'thin', color: { argb: toArgb(COLORS.gray200) } },
      left: { style: 'thin', color: { argb: toArgb(COLORS.gray200) } },
      right: { style: 'thin', color: { argb: toArgb(COLORS.gray200) } },
    };

    // === ROW 1: HEADER BAR ===
    const headerRow = sheet.getRow(1);
    headerRow.height = 36;
    // Merge across all columns
    sheet.mergeCells(1, 1, 1, numDays + 1);
    const headerCell = sheet.getCell(1, 1);
    headerCell.value = `PlaTo  ·  ${plan.location.name}  ·  ${formatDate(weekStart)} – ${formatDate(weekEnd)}${plan.isReleased ? '  ✓ FREIGEGEBEN' : ''}`;
    headerCell.font = { size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    headerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.primary) } };
    headerCell.alignment = { horizontal: 'left', vertical: 'middle' };

    // === ROW 2: SUBTITLE (business + address) ===
    const subLine = [businessName, locationAddress].filter(Boolean).join(' · ');
    if (subLine) {
      const subRow = sheet.getRow(2);
      subRow.height = 20;
      sheet.mergeCells(2, 1, 2, numDays + 1);
      const subCell = sheet.getCell(2, 1);
      subCell.value = subLine;
      subCell.font = { size: 9, italic: true, color: { argb: toArgb('#bfcdf8') } };
      subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.primary) } };
      subCell.alignment = { horizontal: 'left', vertical: 'middle' };
    }

    // === ROW 3: STATS BAR ===
    const statsRowNum = subLine ? 3 : 2;
    const totalSlots = plan.slots.length;
    const assignedSlots = plan.slots.filter((s) => s.assignedEmployee).length;
    const unassignedSlots = totalSlots - assignedSlots;
    const conflictSlots = plan.slots.filter((s) => s.status === 'CONFLICT').length;

    const statsRow = sheet.getRow(statsRowNum);
    statsRow.height = 22;
    sheet.mergeCells(statsRowNum, 1, statsRowNum, numDays + 1);
    const statsCell = sheet.getCell(statsRowNum, 1);
    let statsText = `Gesamt: ${totalSlots} Schichten  ·  Besetzt: ${assignedSlots}  ·  Offen: ${unassignedSlots}`;
    if (conflictSlots > 0) statsText += `  ·  Konflikte: ${conflictSlots}`;
    statsCell.value = statsText;
    statsCell.font = { size: 9, color: { argb: toArgb(COLORS.text) } };
    statsCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.primaryLight) } };
    statsCell.alignment = { horizontal: 'left', vertical: 'middle' };

    // === ROW 4: SPACER ===
    const spacerRowNum = statsRowNum + 1;
    sheet.getRow(spacerRowNum).height = 6;

    // === ROW 5: DAY COLUMN HEADERS ===
    const dayHeaderRowNum = spacerRowNum + 1;
    const dayHeaderRow = sheet.getRow(dayHeaderRowNum);
    dayHeaderRow.height = 30;

    // Time column header
    const timeHeaderCell = sheet.getCell(dayHeaderRowNum, 1);
    timeHeaderCell.value = 'Uhrzeit';
    timeHeaderCell.font = { size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    timeHeaderCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.primaryDark) } };
    timeHeaderCell.alignment = { horizontal: 'center', vertical: 'middle' };
    timeHeaderCell.border = {
      top: { style: 'thin', color: { argb: toArgb(COLORS.primaryDark) } },
      bottom: { style: 'thin', color: { argb: toArgb(COLORS.primaryDark) } },
      left: { style: 'thin', color: { argb: toArgb(COLORS.primaryDark) } },
      right: { style: 'thin', color: { argb: toArgb(COLORS.primaryDark) } },
    };

    // Day headers
    for (let i = 0; i < numDays; i++) {
      const dateKey = displayDates[i];
      const date = new Date(dateKey + 'T00:00:00');
      const dayName = DAY_NAMES_SHORT[date.getDay()];
      const dateStr = formatDateShort(date);

      const cell = sheet.getCell(dayHeaderRowNum, i + 2);
      cell.value = `${dayName} ${dateStr}`;
      cell.font = { size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.accent) } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: toArgb(COLORS.primaryDark) } },
        bottom: { style: 'thin', color: { argb: toArgb(COLORS.primaryDark) } },
        left: { style: 'thin', color: { argb: toArgb(COLORS.primaryDark) } },
        right: { style: 'thin', color: { argb: toArgb(COLORS.primaryDark) } },
      };
    }

    // === DATA ROWS: one per time range ===
    let currentRow = dayHeaderRowNum + 1;
    for (let rowIdx = 0; rowIdx < timeRanges.length; rowIdx++) {
      const tr = timeRanges[rowIdx];
      const [startTime, endTime] = tr.split('-');

      // Determine max slots in any day for this time range (for row height)
      let maxSlots = 1;
      for (const dateKey of displayDates) {
        const daySlots = slotsByDate.get(dateKey) || [];
        const matching = daySlots.filter((s) => s.startTime === startTime && s.endTime === endTime);
        if (matching.length > maxSlots) maxSlots = matching.length;
      }

      const row = sheet.getRow(currentRow);
      row.height = Math.max(26, maxSlots * 18);

      const isAlt = rowIdx % 2 !== 0;
      const rowBgArgb = isAlt ? toArgb(COLORS.gray50) : 'FFFFFFFF';

      // Time cell
      const timeCell = sheet.getCell(currentRow, 1);
      timeCell.value = `${startTime} – ${endTime}`;
      timeCell.font = { size: 9, bold: true, color: { argb: toArgb(COLORS.text) } };
      timeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.primaryLight) } };
      timeCell.alignment = { horizontal: 'center', vertical: 'middle' };
      timeCell.border = {
        top: { style: 'thin', color: { argb: toArgb(COLORS.primaryMedium) } },
        bottom: { style: 'thin', color: { argb: toArgb(COLORS.primaryMedium) } },
        left: { style: 'thin', color: { argb: toArgb(COLORS.primaryMedium) } },
        right: { style: 'thin', color: { argb: toArgb(COLORS.primaryMedium) } },
      };

      // Day cells
      for (let i = 0; i < numDays; i++) {
        const dateKey = displayDates[i];
        const daySlots = slotsByDate.get(dateKey) || [];
        const matchingSlots = daySlots.filter(
          (s) => s.startTime === startTime && s.endTime === endTime,
        );

        const cell = sheet.getCell(currentRow, i + 2);
        cell.border = thinBorder;
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

        if (matchingSlots.length === 0) {
          // No slot — dash
          cell.value = '—';
          cell.font = { size: 9, color: { argb: toArgb(COLORS.gray300) } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBgArgb } };
        } else {
          // Build display text and determine color
          const names: string[] = [];
          let bgArgb = rowBgArgb;
          let fontColor = toArgb(COLORS.text);
          let isBold = false;

          for (const slot of matchingSlots) {
            if (slot.assignedEmployee) {
              const name = `${slot.assignedEmployee.firstName} ${slot.assignedEmployee.lastName}`;
              names.push(name);

              const isAcknowledgedConflict = slot.status === 'CONFLICT' && slot.conflictAcknowledged;
              const isUnacknowledgedConflict = slot.status === 'CONFLICT' && !slot.conflictAcknowledged;

              if (isUnacknowledgedConflict) {
                bgArgb = toArgb(COLORS.redBg);
                fontColor = toArgb(COLORS.red);
              } else if (isAcknowledgedConflict) {
                bgArgb = toArgb(COLORS.amberBg);
                fontColor = toArgb(COLORS.amber);
              } else if (slot.status === 'AUTO_SUGGESTED') {
                bgArgb = toArgb(COLORS.blueBg);
                fontColor = toArgb(COLORS.primary);
              } else if (slot.status === 'SELF_SUGGESTED') {
                bgArgb = toArgb(COLORS.amberBg);
                fontColor = toArgb(COLORS.amber);
              } else {
                bgArgb = toArgb(COLORS.greenBg);
                fontColor = toArgb(COLORS.green);
              }
              isBold = true;
            } else {
              names.push('offen');
              bgArgb = toArgb(COLORS.gray100);
              fontColor = toArgb(COLORS.gray500);
            }
          }

          cell.value = names.join('\n');
          cell.font = { size: 9, bold: isBold, color: { argb: fontColor } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
        }
      }

      currentRow++;
    }

    // === FOOTER ROW ===
    currentRow++;
    sheet.mergeCells(currentRow, 1, currentRow, numDays + 1);
    const footerCell = sheet.getCell(currentRow, 1);
    footerCell.value = `PlaTo — Erstellt am ${formatDate(new Date())}  ·  ${plan.location.name}  ·  ${formatDate(weekStart)} – ${formatDate(weekEnd)}`;
    footerCell.font = { size: 8, italic: true, color: { argb: toArgb(COLORS.textMuted) } };
    footerCell.alignment = { horizontal: 'left', vertical: 'middle' };

    // Print settings
    sheet.pageSetup = {
      orientation: 'landscape',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    };

    // === SHEET 2: EMPLOYEE BLOCKERS (optional) ===
    if (includeBlockers) {
    const employeeBlockers = await this.loadEmployeeBlockers(plan.location.id, weekStart, weekEnd);
    const blockerSheet = workbook.addWorksheet('Abwesenheiten', {
      views: [{ showGridLines: false }],
    });

    // Column widths
    blockerSheet.getColumn(1).width = 22;
    blockerSheet.getColumn(2).width = 14;
    blockerSheet.getColumn(3).width = 30;
    blockerSheet.getColumn(4).width = 30;
    blockerSheet.getColumn(5).width = 30;

    // Header row
    const bHeaderRow = blockerSheet.getRow(1);
    bHeaderRow.height = 32;
    blockerSheet.mergeCells(1, 1, 1, 5);
    const bHeaderCell = blockerSheet.getCell(1, 1);
    bHeaderCell.value = `Mitarbeiter \u2013 Abwesenheiten, Termine & Verf\u00FCgbarkeit  \u00B7  ${plan.location.name}  \u00B7  ${formatDate(weekStart)} \u2013 ${formatDate(weekEnd)}`;
    bHeaderCell.font = { size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    bHeaderCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.primary) } };
    bHeaderCell.alignment = { horizontal: 'left', vertical: 'middle' };

    // Table headers
    const bColHeaderRow = blockerSheet.getRow(2);
    bColHeaderRow.height = 24;
    const bColHeaders = ['Mitarbeiter', 'Art', 'Bezeichnung', 'Details', 'Verf\u00FCgbarkeit'];
    for (let ci = 0; ci < bColHeaders.length; ci++) {
      const cell = blockerSheet.getCell(2, ci + 1);
      cell.value = bColHeaders[ci];
      cell.font = { size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.primaryDark) } };
      cell.alignment = { horizontal: ci === 0 ? 'left' : 'center', vertical: 'middle' };
    }

    let bRow = 3;
    for (let ei = 0; ei < employeeBlockers.length; ei++) {
      const { employee: emp, blockers } = employeeBlockers[ei];
      const isAlt = ei % 2 !== 0;
      const bgArgb = isAlt ? toArgb(COLORS.gray50) : 'FFFFFFFF';

      const { availability } = employeeBlockers[ei];
      const availText = availability.length > 0
        ? availability.map((a) => `${a.day} ${a.times}`).join('\n')
        : '\u2014';

      if (blockers.length === 0) {
        // Single row: either 1 row or enough rows for availability
        const numAvailRows = Math.max(1, availability.length);
        const startRow = bRow;

        for (let ri = 0; ri < numAvailRows; ri++) {
          const row = blockerSheet.getRow(bRow);
          row.height = 22;

          // Name only on first row
          if (ri === 0) {
            const nameCell = blockerSheet.getCell(bRow, 1);
            nameCell.value = `${emp.firstName} ${emp.lastName}`;
            nameCell.font = { size: 9, bold: true, color: { argb: toArgb(COLORS.text) } };
            nameCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
            nameCell.alignment = { vertical: 'middle' };
          } else {
            const nameCell = blockerSheet.getCell(bRow, 1);
            nameCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
          }

          // Blocker columns — dash on first row only
          if (ri === 0) {
            const dashCell = blockerSheet.getCell(bRow, 2);
            dashCell.value = '\u2014';
            dashCell.font = { size: 9, color: { argb: toArgb(COLORS.gray300) } };
            dashCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
            dashCell.alignment = { horizontal: 'center', vertical: 'middle' };
          } else {
            blockerSheet.getCell(bRow, 2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
          }

          for (let ci = 3; ci <= 4; ci++) {
            const c = blockerSheet.getCell(bRow, ci);
            c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
          }

          // Availability column
          if (ri < availability.length) {
            const av = availability[ri];
            const availCell = blockerSheet.getCell(bRow, 5);
            availCell.value = `${av.day} ${av.times}`;
            availCell.font = { size: 9, color: { argb: toArgb(COLORS.green) } };
            availCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.greenLight) } };
            availCell.alignment = { horizontal: 'center', vertical: 'middle' };
          } else {
            const availCell = blockerSheet.getCell(bRow, 5);
            availCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.greenLight) } };
          }

          bRow++;
        }

        // Merge name cell if multiple rows
        if (numAvailRows > 1) {
          blockerSheet.mergeCells(startRow, 1, startRow + numAvailRows - 1, 1);
          blockerSheet.getCell(startRow, 1).alignment = { vertical: 'middle' };
          // Merge blocker columns too
          blockerSheet.mergeCells(startRow, 2, startRow + numAvailRows - 1, 2);
          blockerSheet.mergeCells(startRow, 3, startRow + numAvailRows - 1, 3);
          blockerSheet.mergeCells(startRow, 4, startRow + numAvailRows - 1, 4);
        }
      } else {
        // Rows = max(blockers, availability)
        const numRows = Math.max(blockers.length, availability.length);
        const startRow = bRow;
        for (let ri = 0; ri < numRows; ri++) {
          const row = blockerSheet.getRow(bRow);
          row.height = 22;

          // Name only on first row
          if (ri === 0) {
            const nameCell = blockerSheet.getCell(bRow, 1);
            nameCell.value = `${emp.firstName} ${emp.lastName}`;
            nameCell.font = { size: 9, bold: true, color: { argb: toArgb(COLORS.text) } };
            nameCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
            nameCell.alignment = { vertical: 'middle' };
          } else {
            const nameCell = blockerSheet.getCell(bRow, 1);
            nameCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
          }

          // Blocker columns (type, label, detail)
          if (ri < blockers.length) {
            const b = blockers[ri];

            // Type column
            const typeLabel = b.type === 'vacation' ? 'Urlaub'
              : b.type === 'meeting' ? 'Termin'
              : 'Abwesenheit';
            const typeColor = b.type === 'vacation' ? toArgb(COLORS.primary)
              : b.type === 'meeting' ? toArgb('#7C3AED')
              : toArgb(COLORS.gray700);
            const typeBg = b.type === 'vacation' ? toArgb(COLORS.blueBg)
              : b.type === 'meeting' ? toArgb('#EDE9FE')
              : toArgb(COLORS.gray200);

            const typeCell = blockerSheet.getCell(bRow, 2);
            typeCell.value = typeLabel;
            typeCell.font = { size: 8, bold: true, color: { argb: typeColor } };
            typeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: typeBg } };
            typeCell.alignment = { horizontal: 'center', vertical: 'middle' };
            typeCell.border = {
              top: { style: 'thin', color: { argb: toArgb(COLORS.gray200) } },
              bottom: { style: 'thin', color: { argb: toArgb(COLORS.gray200) } },
              left: { style: 'thin', color: { argb: toArgb(COLORS.gray200) } },
              right: { style: 'thin', color: { argb: toArgb(COLORS.gray200) } },
            };

            // Label column
            const labelCell = blockerSheet.getCell(bRow, 3);
            labelCell.value = b.label;
            labelCell.font = { size: 9, bold: true, color: { argb: toArgb(COLORS.text) } };
            labelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
            labelCell.alignment = { horizontal: 'center', vertical: 'middle' };

            // Detail column
            const detailCell = blockerSheet.getCell(bRow, 4);
            detailCell.value = b.detail;
            detailCell.font = { size: 9, color: { argb: toArgb(COLORS.gray700) } };
            detailCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
            detailCell.alignment = { horizontal: 'center', vertical: 'middle' };
          } else {
            // Empty blocker cells for overflow availability rows
            for (let ci = 2; ci <= 4; ci++) {
              blockerSheet.getCell(bRow, ci).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
            }
          }

          // Availability column
          if (ri < availability.length) {
            const av = availability[ri];
            const availCell = blockerSheet.getCell(bRow, 5);
            availCell.value = `${av.day} ${av.times}`;
            availCell.font = { size: 9, color: { argb: toArgb(COLORS.green) } };
            availCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.greenLight) } };
            availCell.alignment = { horizontal: 'center', vertical: 'middle' };
          } else {
            const availCell = blockerSheet.getCell(bRow, 5);
            availCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: toArgb(COLORS.greenLight) } };
          }

          bRow++;
        }

        // Merge name cell if multiple rows
        if (numRows > 1) {
          blockerSheet.mergeCells(startRow, 1, startRow + numRows - 1, 1);
          blockerSheet.getCell(startRow, 1).alignment = { vertical: 'middle' };
        }
      }
    }

    // Footer
    bRow++;
    blockerSheet.mergeCells(bRow, 1, bRow, 5);
    const bFooterCell = blockerSheet.getCell(bRow, 1);
    bFooterCell.value = `PlaTo — Erstellt am ${formatDate(new Date())}  ·  ${plan.location.name}`;
    bFooterCell.font = { size: 8, italic: true, color: { argb: toArgb(COLORS.textMuted) } };
    bFooterCell.alignment = { horizontal: 'left', vertical: 'middle' };

    blockerSheet.pageSetup = {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    };
    } // end if includeBlockers

    const buffer = await workbook.xlsx.writeBuffer();
    return { buffer: Buffer.from(buffer), filename };
  }
}
