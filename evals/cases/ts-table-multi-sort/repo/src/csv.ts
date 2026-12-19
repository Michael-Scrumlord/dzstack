import { buildTable } from './table.ts';
import type { Row, TableOptions } from './table.ts';

export interface CsvOptions<R extends Row> extends TableOptions<R> {
  delimiter?: ',' | '\t';
  includeHeader?: boolean;
  lineEnding?: '\n' | '\r\n';
}

function escapeField(field: string, delimiter: string): string {
  if (field.includes(delimiter) || /["\r\n]/.test(field)) {
    return `"${field.replaceAll('"', '""')}"`;
  }
  return field;
}

function joinFields(fields: readonly string[], delimiter: string): string {
  return fields.map((field) => escapeField(field, delimiter)).join(delimiter);
}

export function renderCsv<R extends Row>(rows: readonly R[], options: CsvOptions<R>): string {
  const { delimiter = ',', includeHeader = true, lineEnding = '\n' } = options;
  const table = buildTable(rows, options);
  const lines: string[] = [];

  if (includeHeader) {
    lines.push(joinFields(table.columns.map((column) => column.label), delimiter));
  }
  for (const row of table.body) {
    lines.push(joinFields(row, delimiter));
  }

  return lines.join(lineEnding);
}
