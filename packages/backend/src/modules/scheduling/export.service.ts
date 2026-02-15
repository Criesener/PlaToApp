import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import PDFDocument from 'pdfkit';
import * as ExcelJS from 'exceljs';

const STATUS_LABELS: Record<string, string> = {
  ASSIGNED: 'Assigned',
  UNASSIGNED: 'Unassigned',
  AUTO_SUGGESTED: 'Auto-Suggested',
  SELF_SUGGESTED: 'Self-Suggested',
  CONFLICT: 'Conflict',
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

@Injectable()
export class ExportService {
  constructor(private prisma: PrismaService) {}

  private async loadPlanData(weekPlanId: string) {
    const plan = await this.prisma.weekPlan.findUnique({
      where: { id: weekPlanId },
      include: {
        location: { select: { id: true, name: true } },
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

  async generatePdf(weekPlanId: string): Promise<Buffer> {
    const plan = await this.loadPlanData(weekPlanId);

    const weekStart = new Date(plan.weekStartDate);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    const formatDate = (d: Date) =>
      `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getFullYear()}`;

    // Group slots by date
    const slotsByDate = new Map<string, typeof plan.slots>();
    for (const slot of plan.slots) {
      const dateKey = slot.date.toISOString().slice(0, 10);
      if (!slotsByDate.has(dateKey)) slotsByDate.set(dateKey, []);
      slotsByDate.get(dateKey)!.push(slot);
    }

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ layout: 'landscape', size: 'A4', margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header
      doc.fontSize(18).font('Helvetica-Bold').text(plan.location.name, { align: 'center' });
      doc.fontSize(12).font('Helvetica').text(
        `${formatDate(weekStart)} - ${formatDate(weekEnd)}`,
        { align: 'center' },
      );
      doc.moveDown(0.5);

      if (plan.isReleased) {
        doc.fontSize(9).fillColor('#059669').text('Released', { align: 'center' });
        doc.fillColor('#000000');
      }
      doc.moveDown(1);

      // Table
      const pageWidth = doc.page.width - 80; // margins
      const colWidths = [80, 70, 60, 60, 180, 90];
      const colHeaders = ['Day', 'Date', 'Start', 'End', 'Employee', 'Status'];
      const startX = 40;
      let y = doc.y;

      // Table header
      doc.fontSize(9).font('Helvetica-Bold');
      let x = startX;
      for (let i = 0; i < colHeaders.length; i++) {
        doc.rect(x, y, colWidths[i], 20).fill('#E5E7EB').stroke('#D1D5DB');
        doc.fillColor('#111827').text(colHeaders[i], x + 4, y + 5, { width: colWidths[i] - 8 });
        x += colWidths[i];
      }
      y += 20;

      // Table rows
      doc.font('Helvetica').fontSize(8);
      const sortedDates = [...slotsByDate.keys()].sort();
      for (const dateKey of sortedDates) {
        const daySlots = slotsByDate.get(dateKey)!;
        const date = new Date(dateKey);
        const dayName = DAY_NAMES[date.getDay()];

        for (const slot of daySlots) {
          // Check if we need a new page
          if (y + 18 > doc.page.height - 40) {
            doc.addPage();
            y = 40;
            // Repeat header
            doc.fontSize(9).font('Helvetica-Bold');
            x = startX;
            for (let i = 0; i < colHeaders.length; i++) {
              doc.rect(x, y, colWidths[i], 20).fill('#E5E7EB').stroke('#D1D5DB');
              doc.fillColor('#111827').text(colHeaders[i], x + 4, y + 5, { width: colWidths[i] - 8 });
              x += colWidths[i];
            }
            y += 20;
            doc.font('Helvetica').fontSize(8);
          }

          const isAssigned = !!slot.assignedEmployee;
          const bgColor = isAssigned ? '#F0FDF4' : slot.status === 'CONFLICT' ? '#FEF2F2' : '#FFFFFF';
          const employeeName = slot.assignedEmployee
            ? `${slot.assignedEmployee.firstName} ${slot.assignedEmployee.lastName}`
            : '—';

          x = startX;
          const rowData = [
            dayName,
            formatDate(date),
            slot.startTime,
            slot.endTime,
            employeeName,
            STATUS_LABELS[slot.status] || slot.status,
          ];

          for (let i = 0; i < rowData.length; i++) {
            doc.rect(x, y, colWidths[i], 18).fill(bgColor).stroke('#E5E7EB');
            doc.fillColor('#374151').text(rowData[i], x + 4, y + 4, { width: colWidths[i] - 8 });
            x += colWidths[i];
          }
          y += 18;
        }
      }

      // Summary
      doc.moveDown(1);
      const totalSlots = plan.slots.length;
      const assignedSlots = plan.slots.filter((s) => s.assignedEmployee).length;
      doc.fontSize(9).fillColor('#374151')
        .text(`Total: ${totalSlots} slots | Assigned: ${assignedSlots} | Unassigned: ${totalSlots - assignedSlots}`);

      doc.end();
    });
  }

  async generateExcel(weekPlanId: string): Promise<Buffer> {
    const plan = await this.loadPlanData(weekPlanId);

    const weekStart = new Date(plan.weekStartDate);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    const formatDate = (d: Date) =>
      `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getFullYear()}`;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'PlaTo';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Week Plan');

    // Title row
    sheet.mergeCells('A1:F1');
    const titleCell = sheet.getCell('A1');
    titleCell.value = `${plan.location.name} — ${formatDate(weekStart)} - ${formatDate(weekEnd)}`;
    titleCell.font = { size: 14, bold: true };
    titleCell.alignment = { horizontal: 'center' };

    // Headers
    const headerRow = sheet.addRow(['Day', 'Date', 'Start', 'End', 'Employee', 'Status']);
    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE5E7EB' },
      };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      };
    });

    // Group slots by date
    const slotsByDate = new Map<string, typeof plan.slots>();
    for (const slot of plan.slots) {
      const dateKey = slot.date.toISOString().slice(0, 10);
      if (!slotsByDate.has(dateKey)) slotsByDate.set(dateKey, []);
      slotsByDate.get(dateKey)!.push(slot);
    }

    const sortedDates = [...slotsByDate.keys()].sort();
    for (const dateKey of sortedDates) {
      const daySlots = slotsByDate.get(dateKey)!;
      const date = new Date(dateKey);
      const dayName = DAY_NAMES[date.getDay()];

      for (const slot of daySlots) {
        const employeeName = slot.assignedEmployee
          ? `${slot.assignedEmployee.firstName} ${slot.assignedEmployee.lastName}`
          : '';
        const status = STATUS_LABELS[slot.status] || slot.status;

        const row = sheet.addRow([
          dayName,
          formatDate(date),
          slot.startTime,
          slot.endTime,
          employeeName,
          status,
        ]);

        // Color code status
        const statusCell = row.getCell(6);
        if (slot.status === 'ASSIGNED') {
          statusCell.font = { color: { argb: 'FF059669' } };
        } else if (slot.status === 'CONFLICT') {
          statusCell.font = { color: { argb: 'FFDC2626' } };
        } else if (slot.status === 'UNASSIGNED') {
          statusCell.font = { color: { argb: 'FF6B7280' } };
        }
      }
    }

    // Auto-fit columns
    sheet.columns = [
      { width: 12 },
      { width: 14 },
      { width: 10 },
      { width: 10 },
      { width: 28 },
      { width: 16 },
    ];

    // Auto-filter
    sheet.autoFilter = {
      from: { row: 2, column: 1 },
      to: { row: sheet.rowCount, column: 6 },
    };

    // Summary row
    sheet.addRow([]);
    const totalSlots = plan.slots.length;
    const assignedSlots = plan.slots.filter((s) => s.assignedEmployee).length;
    const summaryRow = sheet.addRow([
      `Total: ${totalSlots} slots`,
      '',
      '',
      '',
      `Assigned: ${assignedSlots}`,
      `Unassigned: ${totalSlots - assignedSlots}`,
    ]);
    summaryRow.font = { bold: true, italic: true };

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
}
