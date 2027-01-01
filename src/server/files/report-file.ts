/** A report as plain tables. The Excel and the PDF file are both made from it, so they agree. */
export interface ReportFile {
  club: string;
  title: string;
  subtitle: string;
  /** When and for whom it was made. */
  made: string;
  /** "Page {page} of {pages}" for the PDF. */
  page: (page: number, pages: number) => string;
  /** The figures that matter most, at the top of the PDF and on the first sheet. */
  highlights: { label: string; value: string; hint?: string }[];
  tables: ReportTable[];
  notes: { title: string; lines: string[] };
}

export type ColumnKind = 'text' | 'money' | 'count' | 'percent';
export interface ReportTable {
  title: string;
  /** The name of the Excel sheet, 31 characters at most. */
  sheet: string;
  note?: string;
  columns: {
    label: string;
    kind: ColumnKind;
    /** How many parts of the width this column gets. */
    wide?: number;
    /**
     * Works the cell out from the others of its row, as an Excel formula. `$1` is the first
     * column. The cell still holds its value, for programs that don't calculate.
     */
    formula?: string;
  }[];
  rows: ReportRow[];
  /** A long list for the accountant. It is only in the Excel file. */
  excelOnly?: boolean;
  /** Draws the numbers of this column as bars under the table in the PDF. */
  bars?: { column: number; labels: string[] };
}
export interface ReportRow {
  /** Money is in whole pounds with piastres behind the point. A percentage is 0.25 for 25 %. */
  cells: (string | number | null)[];
  look?: 'group' | 'total';
  /** The rows this one adds up, counted from 0. Excel gets them as a formula. */
  adds?: number[];
}
