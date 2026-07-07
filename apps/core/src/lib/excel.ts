/**
 * Excel utilities — build .xlsx files with formatting.
 */

import ExcelJS from 'exceljs';
import type { Response } from '@vercel/node';

export interface ExcelColumn {
  header: string;
  key: string;
  width?: number;
  format?: string;
}

export interface ExcelSheet {
  name: string;
  columns: ExcelColumn[];
  rows: Record<string, unknown>[];
}

/**
 * Build an Excel workbook with one or more sheets.
 * - Header row: bold + frozen + auto-filter
 * - Data rows: typed (number, date, string)
 */
export async function buildExcelWorkbook(sheets: ExcelSheet[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'QRIS Gateway';
  workbook.created = new Date();

  for (const sheet of sheets) {
    const ws = workbook.addWorksheet(sheet.name, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    // Define columns
    ws.columns = sheet.columns.map((col) => ({
      header: col.header,
      key: col.key,
      width: col.width ?? 20,
    }));

    // Style header row
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1F2937' }, // gray-800
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
    headerRow.height = 22;

    // Add data rows
    for (const rowData of sheet.rows) {
      const row = ws.addRow(rowData);
      // Apply number format if specified
      sheet.columns.forEach((col, idx) => {
        const cell = row.getCell(idx + 1);
        if (col.format) {
          cell.numFmt = col.format;
        }
      });
    }

    // Auto-filter on header
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: sheet.columns.length },
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/**
 * Build Excel response with proper headers.
 */
export function excelResponse(filename: string, buffer: Buffer): Response {
  return new Response(buffer as BodyInit, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  }) as Response;
}
