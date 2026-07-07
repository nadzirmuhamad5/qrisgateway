/**
 * CSV utilities — escape + serialize.
 */

/**
 * Escape a value for CSV cell.
 * - Wraps in quotes if contains comma, quote, newline
 * - Doubles internal quotes
 */
export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = typeof value === 'string' ? value : String(value);

  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Build CSV row from array of values.
 */
export function csvRow(values: unknown[]): string {
  return values.map(csvEscape).join(',');
}

/**
 * Build full CSV document from rows.
 * First row is header.
 */
export function csvDocument(headers: string[], rows: unknown[][]): string {
  const headerLine = csvRow(headers);
  const dataLines = rows.map((r) => csvRow(r));
  return [headerLine, ...dataLines].join('\r\n'); // RFC 4180 uses CRLF
}

/**
 * Set HTTP headers for CSV download response.
 */
export function csvResponse(filename: string, csv: string): Response {
  // Prepend BOM for Excel UTF-8 compatibility
  const bom = '\uFEFF';
  const body = bom + csv;

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
