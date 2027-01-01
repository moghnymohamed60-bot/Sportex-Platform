import path from 'node:path';
import PDFDocument from 'pdfkit';
import type { ColumnKind, ReportFile, ReportTable } from './report-file';

const NAVY = '#10182d';
const BLUE = '#176bff';
const LIME = '#b7f34a';
const TINT = '#e7f0ff';
const STEEL = '#56647a';
const BORDER = '#dde4ea';
const RED = '#b42318';

const MARGIN = 40;
/** The heading of a table has room for two lines. */
const HEAD = 30;
const FONTS = path.join(process.cwd(), 'src/assets/fonts');
const ARABIC = /[\u0600-\u06ff]/;

const numbers = (digits: number) =>
  new Intl.NumberFormat('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const two = numbers(2);
const none = numbers(0);
const one = numbers(1);

/** Accountants write what is below zero in brackets. */
export function written(value: string | number | null, kind: ColumnKind): string {
  if (value === null) return kind === 'text' ? '' : '–';
  if (typeof value === 'string') return value;
  const size = Math.abs(value);
  const text =
    kind === 'money'
      ? two.format(size)
      : kind === 'percent'
        ? `${one.format(size * 100)}%`
        : none.format(size);
  return !/[1-9]/.test(text) ? '–' : value < 0 ? `(${text})` : text;
}

/** The report on A4 pages, ready to print or to send. */
export function pdfFile(file: ReportFile): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
    bufferPages: true,
    info: { Title: `${file.title}, ${file.subtitle}`, Author: file.club },
  });
  const done = new Promise<Buffer>((resolve, reject) => {
    const parts: Buffer[] = [];
    doc.on('data', (part: Buffer) => parts.push(part));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    doc.on('error', reject);
  });
  for (const script of ['latin', 'arabic']) {
    for (const weight of [400, 700]) {
      doc.registerFont(
        `${script}${weight}`,
        path.join(FONTS, `cairo-${script}-${weight}-normal.woff`),
      );
    }
  }
  const width = doc.page.width - 2 * MARGIN;
  const bottom = doc.page.height - MARGIN - 24;
  const font = (text: string, bold: boolean, size: number, colour: string) =>
    doc
      .font(`${ARABIC.test(text) ? 'arabic' : 'latin'}${bold ? 700 : 400}`)
      .fontSize(size)
      .fillColor(colour);
  /** One line of text in a box, cut off when it does not fit. */
  const line = (
    text: string,
    x: number,
    y: number,
    wide: number,
    { bold = false, size = 8.5, colour = NAVY, align = 'left' as 'left' | 'center' | 'right' } = {},
  ) =>
    font(text, bold, size, colour).text(text, x, y, {
      width: wide,
      height: size * 1.9,
      align,
      ellipsis: true,
      lineBreak: true,
    });
  let y = 0;
  const room = (height: number) => {
    if (y + height <= bottom) return false;
    doc.addPage();
    y = MARGIN;
    return true;
  };

  // The head of the first page.
  doc.rect(0, 0, doc.page.width, 104).fill(NAVY);
  doc.rect(0, 104, doc.page.width, 4).fill(LIME);
  line(file.club, MARGIN, 20, width, { size: 9, colour: '#ffffff' });
  line(file.title, MARGIN, 34, width, { size: 18, bold: true, colour: '#ffffff' });
  line(file.subtitle, MARGIN, 64, width, { size: 9.5, colour: '#ffffff' });
  line(file.made, MARGIN, 80, width, { size: 7.5, colour: '#c3cee0' });
  y = 126;

  const gap = 10;
  const across = 3;
  const box = (width - gap * (across - 1)) / across;
  for (let index = 0; index < file.highlights.length; index += across) {
    for (const [column, { label, value, hint }] of file.highlights
      .slice(index, index + across)
      .entries()) {
      const x = MARGIN + column * (box + gap);
      doc.roundedRect(x, y, box, 58, 6).lineWidth(0.8).strokeColor(BORDER).stroke();
      line(label, x + 10, y + 7, box - 20, { size: 7.5, colour: STEEL });
      line(value, x + 10, y + 19, box - 20, { size: 13, bold: true });
      if (hint) line(hint, x + 10, y + 41, box - 20, { size: 7, colour: STEEL });
    }
    y += 58 + gap;
  }
  y += 8;

  for (const table of file.tables) if (!table.excelOnly) drawTable(table);

  const { title, lines } = file.notes;
  room(60);
  line(title, MARGIN, y, width, { size: 11, bold: true });
  y += 22;
  for (const note of lines) {
    font(note, false, 8, STEEL);
    const height = doc.heightOfString(note, { width: width - 12 });
    room(height + 4);
    font('•', false, 8, STEEL).text('•', MARGIN, y, { lineBreak: false });
    font(note, false, 8, STEEL).text(note, MARGIN + 12, y, { width: width - 12 });
    y += height + 4;
  }

  const { count } = doc.bufferedPageRange();
  for (let index = 0; index < count; index++) {
    doc.switchToPage(index);
    // Writing below the margin would start a new page.
    doc.page.margins.bottom = 0;
    const foot = doc.page.height - MARGIN;
    line(`${file.club} · ${file.title} · ${file.subtitle}`, MARGIN, foot, width - 90, {
      size: 7,
      colour: STEEL,
    });
    line(file.page(index + 1, count), MARGIN + width - 90, foot, 90, {
      size: 7,
      colour: STEEL,
      align: 'right',
    });
  }
  doc.end();
  return done;

  function drawTable({ title: name, note, columns, rows, bars }: ReportTable) {
    const parts = columns.map(({ kind, wide }) => wide ?? (kind === 'text' ? 2 : 1));
    const all = parts.reduce((sum, part) => sum + part, 0);
    const widths = parts.map((part) => (part / all) * width);
    const starts = widths.map((_, index) =>
      widths.slice(0, index).reduce((sum, part) => sum + part, MARGIN),
    );
    const high = 17;
    const head = () => {
      doc.rect(MARGIN, y, width, HEAD).fill(NAVY);
      for (const [index, { label, kind }] of columns.entries()) {
        const wide = (widths[index] ?? 0) - 10;
        font(label, true, 7, '#ffffff');
        const height = Math.min(doc.heightOfString(label, { width: wide }), HEAD);
        doc.text(label, (starts[index] ?? 0) + 5, y + (HEAD - height) / 2, {
          width: wide,
          height: HEAD * 2,
          align: kind === 'text' ? 'left' : 'right',
        });
      }
      y += HEAD;
    };
    // A heading alone at the end of a page helps nobody.
    room(Math.min(110, 60 + rows.length * high));
    line(name, MARGIN, y, width, { size: 11, bold: true });
    y += 20;
    if (note) {
      font(note, false, 7.5, STEEL);
      const height = doc.heightOfString(note, { width });
      doc.text(note, MARGIN, y, { width });
      y += height + 5;
    }
    head();
    for (const { cells, look } of rows) {
      if (room(high)) head();
      if (look === 'group') doc.rect(MARGIN, y, width, high).fill(TINT);
      doc
        .moveTo(MARGIN, look === 'total' ? y : y + high)
        .lineTo(MARGIN + width, look === 'total' ? y : y + high)
        .lineWidth(look === 'total' ? 1 : 0.5)
        .strokeColor(look === 'total' ? NAVY : BORDER)
        .stroke();
      for (const [index, { kind }] of columns.entries()) {
        const value = cells[index] ?? null;
        const text = written(value, kind);
        const indent = index === 0 && !look ? 5 : 0;
        line(text, (starts[index] ?? 0) + 5 + indent, y + 1.5, (widths[index] ?? 0) - 10 - indent, {
          size: 7.5,
          bold: Boolean(look),
          colour: typeof value === 'number' && value < 0 ? RED : NAVY,
          align: kind === 'text' ? 'left' : 'right',
        });
      }
      y += high;
    }
    if (bars)
      drawBars(
        rows.filter(({ look }) => !look).map(({ cells }) => cells),
        bars,
      );
    y += 20;
  }

  function drawBars(
    rows: (string | number | null)[][],
    { column, labels }: NonNullable<ReportTable['bars']>,
  ) {
    const high = 90;
    if (!rows.length) return;
    y += 12;
    room(high + 24);
    const values = rows.map((cells) => Number(cells[column] ?? 0));
    const most = Math.max(1, ...values);
    const step = width / rows.length;
    for (const [index, value] of values.entries()) {
      const tall = (Math.max(value, 0) / most) * (high - 14);
      const x = MARGIN + index * step;
      if (tall > 0.3) doc.rect(x + step * 0.2, y + high - tall, step * 0.6, tall).fill(BLUE);
      line(value ? none.format(value) : '–', x, y + high - tall - 13, step, {
        size: 6.5,
        align: 'center',
      });
      line(labels[index] ?? '', x, y + high + 3, step, {
        size: 6.5,
        colour: STEEL,
        align: 'center',
      });
    }
    doc
      .moveTo(MARGIN, y + high)
      .lineTo(MARGIN + width, y + high)
      .lineWidth(0.8)
      .strokeColor(BORDER)
      .stroke();
    y += high + 18;
  }
}
