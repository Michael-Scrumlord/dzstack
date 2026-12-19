export type Cell = string | number | boolean | null | undefined;
export type PresentCell = NonNullable<Cell>;
export type Row = Readonly<Record<string, Cell>>;
export type Alignment = 'left' | 'center' | 'right';

export interface Column<R extends Row> {
  key: string;
  label?: string;
  align?: Alignment;
  value?: (row: R) => Cell;
  format?: (value: PresentCell, row: R) => string;
}

export interface TableOptions<R extends Row> {
  columns: readonly Column<R>[];
  emptyCell?: string;
}

export interface TableColumn {
  label: string;
  align?: Alignment;
}

export interface Table {
  columns: TableColumn[];
  body: string[][];
}

function validateColumns<R extends Row>(columns: readonly Column<R>[]): void {
  const seen = new Set<string>();
  for (const column of columns) {
    if (seen.has(column.key)) {
      throw new Error(`Duplicate column: ${column.key}`);
    }
    seen.add(column.key);
  }
}

function readCell<R extends Row>(row: R, column: Column<R>): Cell {
  return column.value ? column.value(row) : row[column.key];
}

function renderCell<R extends Row>(row: R, column: Column<R>, emptyCell: string): string {
  const value = readCell(row, column);
  if (value === null || value === undefined) {
    return emptyCell;
  }
  return column.format ? column.format(value, row) : String(value);
}

export function buildTable<R extends Row>(rows: readonly R[], options: TableOptions<R>): Table {
  const { columns, emptyCell = '' } = options;
  validateColumns(columns);

  return {
    columns: columns.map(({ key, label, align }) => ({ label: label ?? key, align })),
    body: rows.map((row) => columns.map((column) => renderCell(row, column, emptyCell))),
  };
}
