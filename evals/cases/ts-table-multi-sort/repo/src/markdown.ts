import { buildTable } from './table.ts';
import type { Alignment, Row, TableOptions } from './table.ts';

const separators: Record<Alignment, string> = {
  left: ':---',
  center: ':---:',
  right: '---:',
};

export interface MarkdownOptions<R extends Row> extends TableOptions<R> {
  padColumns?: boolean;
}

function escapeCell(cell: string): string {
  return cell
    .replaceAll('\\', '\\\\')
    .replaceAll('|', '\\|')
    .replace(/\r\n|\r|\n/g, '<br>');
}

function pipeRow(cells: readonly string[]): string {
  return `| ${cells.join(' | ')} |`;
}

function padTable(lines: readonly string[][]): string[][] {
  const widths = lines[0].map((cell) => cell.length);
  for (const line of lines) {
    for (const [index, cell] of line.entries()) {
      widths[index] = Math.max(widths[index], cell.length);
    }
  }

  return lines.map((line) => line.map((cell, index) => cell.padEnd(widths[index])));
}

export function renderMarkdown<R extends Row>(
  rows: readonly R[],
  options: MarkdownOptions<R>,
): string {
  const table = buildTable(rows, options);
  const header = table.columns.map(({ label }) => escapeCell(label));
  const separator = table.columns.map(({ align }) => align ? separators[align] : '---');
  const body = table.body.map((row) => row.map(escapeCell));
  const lines = [header, separator, ...body];
  return (options.padColumns ? padTable(lines) : lines).map(pipeRow).join('\n');
}
