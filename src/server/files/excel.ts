import type { ColumnKind, ReportFile, ReportTable } from './report-file';
import { zip } from './zip';

// The site's colours, as Excel writes them.
const NAVY = 'FF10182D';
const TINT = 'FFE7F0FF';
const STEEL = 'FF56647A';
const BORDER = 'FFDDE4EA';

/** Accountants write what is below zero in brackets. */
const FORMATS = [
  '#,##0.00_);[Red]\\(#,##0.00\\);\\–_)',
  '#,##0_);[Red]\\(#,##0\\);\\–_)',
  '0.0%_);[Red]\\(0.0%\\);\\–_)',
];
const FIRST_FORMAT = 164;
const KINDS: ColumnKind[] = ['text', 'money', 'count', 'percent'];
const LOOKS = ['plain', 'group', 'total'] as const;

// Styles 0 to 11 are each look in each kind. These come behind them.
const TITLE = 12;
const SUBTITLE = 13;
const HEAD = 14;
const HEAD_NUMBER = 15;
const NOTE = 16;
const VALUE = 17;
const style = (kind: ColumnKind, look: (typeof LOOKS)[number] = 'plain') =>
  LOOKS.indexOf(look) * KINDS.length + KINDS.indexOf(kind);

const escape = (text: string) =>
  text
    // XML has no way to write these at all.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** "A" for 0 and "AA" for 26. */
export const letter = (index: number): string =>
  (index >= 26 ? letter(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + (index % 26));

type Cell = { at: string; style: number; value: string | number | null; formula?: string };
const cellXml = ({ at, style: look, value, formula }: Cell) => {
  if (value === null) return `<c r="${at}" s="${look}"/>`;
  // A text is never a formula, whatever a member wrote in it.
  if (typeof value === 'string') {
    return `<c r="${at}" s="${look}" t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;
  }
  return `<c r="${at}" s="${look}">${formula ? `<f>${escape(formula)}</f>` : ''}<v>${value}</v></c>`;
};
const rowXml = (number: number, cells: Cell[], height?: number) =>
  `<row r="${number}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.map(cellXml).join('')}</row>`;

const sheetXml = ({
  rows,
  widths,
  freeze,
  filter,
  merges = [],
}: {
  rows: string[];
  widths: number[];
  /** The row whose heading stays on the screen. */
  freeze?: number;
  filter?: string;
  merges?: string[];
}) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0">${
  freeze
    ? `<pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/>`
    : ''
}</sheetView></sheetViews><cols>${widths
  .map(
    (width, index) =>
      `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
  )
  .join(
    '',
  )}</cols><sheetData>${rows.join('')}</sheetData>${filter ? `<autoFilter ref="${filter}"/>` : ''}${
  merges.length
    ? `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
    : ''
}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;L&amp;A&amp;R&amp;P / &amp;N</oddFooter></headerFooter></worksheet>`;

/** "B5:B9" and "B12" joined, for the rows that a total adds up. */
function ranges(rows: number[], column: string) {
  const found: [number, number][] = [];
  for (const row of [...rows].sort((a, b) => a - b)) {
    const last = found.at(-1);
    if (last && row === last[1] + 1) last[1] = row;
    else found.push([row, row]);
  }
  return found
    .map(([from, to]) => (from === to ? `${column}${from}` : `${column}${from}:${column}${to}`))
    .join(',');
}

function tableSheet(table: ReportTable, file: ReportFile) {
  const { columns } = table;
  const rows = [
    rowXml(1, [{ at: 'A1', style: TITLE, value: table.title }], 26),
    rowXml(2, [{ at: 'A2', style: SUBTITLE, value: `${file.club} · ${file.subtitle}` }]),
    rowXml(3, table.note ? [{ at: 'A3', style: NOTE, value: table.note }] : []),
    rowXml(
      5,
      columns.map(({ label, kind }, index) => ({
        at: `${letter(index)}5`,
        style: kind === 'text' ? HEAD : HEAD_NUMBER,
        value: label,
      })),
      32,
    ),
  ];
  const start = 6;
  for (const [index, { cells, look, adds }] of table.rows.entries()) {
    const number = start + index;
    rows.push(
      rowXml(
        number,
        columns.map(({ kind, formula }, column) => {
          const at = letter(column);
          return {
            at: `${at}${number}`,
            style: style(kind, look ?? 'plain'),
            value: cells[column] ?? null,
            formula:
              formula?.replace(
                /\$(\d+)/g,
                (_, one: string) => `${letter(Number(one) - 1)}${number}`,
              ) ??
              (adds?.length && kind !== 'text'
                ? `SUM(${ranges(
                    adds.map((row) => row + start),
                    at,
                  )})`
                : undefined),
          };
        }),
      ),
    );
  }
  const total = table.rows.at(-1)?.look === 'total' ? 1 : 0;
  const last = start + table.rows.length - 1 - total;
  return sheetXml({
    rows,
    widths: columns.map(({ kind, wide = 1 }) => (kind === 'text' ? 18 * wide : 16)),
    freeze: 5,
    filter:
      table.excelOnly && table.rows.length ? `A5:${letter(columns.length - 1)}${last}` : undefined,
  });
}

function firstSheet(file: ReportFile) {
  const lines: [string | null, string | null, string | null, number, number?][] = [
    [file.title, null, null, TITLE, 26],
    [`${file.club} · ${file.subtitle}`, null, null, SUBTITLE],
    [file.made, null, null, NOTE],
    [null, null, null, NOTE],
  ];
  const rows = lines.map(([value, , , look, height], index) =>
    rowXml(index + 1, [{ at: `A${index + 1}`, style: look, value }], height),
  );
  let number = rows.length;
  for (const { label, value, hint } of file.highlights) {
    number++;
    rows.push(
      rowXml(number, [
        { at: `A${number}`, style: style('text'), value: label },
        { at: `B${number}`, style: VALUE, value },
        { at: `C${number}`, style: NOTE, value: hint ?? null },
      ]),
    );
  }
  number += 2;
  rows.push(
    rowXml(number, [
      { at: `A${number}`, style: HEAD, value: file.notes.title },
      { at: `B${number}`, style: HEAD, value: null },
      { at: `C${number}`, style: HEAD, value: null },
    ]),
  );
  const merges: string[] = [];
  for (const line of file.notes.lines) {
    number++;
    merges.push(`A${number}:C${number}`);
    rows.push(
      rowXml(
        number,
        [{ at: `A${number}`, style: NOTE, value: line }],
        // Excel does not grow a merged row by itself.
        16 * Math.ceil(line.length / 110) + 4,
      ),
    );
  }
  return sheetXml({ rows, widths: [38, 26, 52], merges });
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="${FORMATS.length}">${FORMATS.map(
  (code, index) => `<numFmt numFmtId="${FIRST_FORMAT + index}" formatCode="${escape(code)}"/>`,
).join('')}</numFmts><fonts count="6">${[
  '<sz val="11"/><name val="Calibri"/>',
  '<b/><sz val="11"/><name val="Calibri"/>',
  `<b/><sz val="16"/><color rgb="${NAVY}"/><name val="Calibri"/>`,
  `<sz val="11"/><color rgb="${STEEL}"/><name val="Calibri"/>`,
  '<b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/>',
  `<sz val="10"/><color rgb="${STEEL}"/><name val="Calibri"/>`,
]
  .map((font) => `<font>${font}</font>`)
  .join(
    '',
  )}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${[
  NAVY,
  TINT,
]
  .map(
    (colour) =>
      `<fill><patternFill patternType="solid"><fgColor rgb="${colour}"/><bgColor indexed="64"/></patternFill></fill>`,
  )
  .join(
    '',
  )}</fills><borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="${BORDER}"/></bottom><diagonal/></border><border><left/><right/><top style="thin"><color rgb="${NAVY}"/></top><bottom style="double"><color rgb="${NAVY}"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="18">${[
  ...LOOKS.flatMap((look) =>
    KINDS.map((kind) => {
      const format = kind === 'text' ? 0 : FIRST_FORMAT + KINDS.indexOf(kind) - 1;
      const [font, fill, border] = { plain: [0, 0, 1], group: [1, 3, 1], total: [1, 0, 2] }[look];
      return `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>`;
    }),
  ),
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
  '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
  '<xf numFmtId="0" fontId="4" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>',
  '<xf numFmtId="0" fontId="4" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>',
  '<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="0"/></xf>',
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>',
].join('')}</cellXfs></styleSheet>`;

const TYPES = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** One sheet with the main figures and one for each table, with working formulas. */
export function excelFile(file: ReportFile, first: string): Buffer {
  const sheets = [
    { name: first, xml: firstSheet(file) },
    ...file.tables.map((table) => ({ name: table.sheet, xml: tableSheet(table, file) })),
  ];
  return zip([
    {
      name: '[Content_Types].xml',
      text: `${HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPES}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPES}.styles+xml"/>${sheets
        .map(
          (_, index) =>
            `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="${TYPES}.worksheet+xml"/>`,
        )
        .join('')}</Types>`,
    },
    {
      name: '_rels/.rels',
      text: `${HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      // Excel works the formulas out again when it opens the file.
      text: `${HEADER}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${sheets
        .map(
          ({ name }, index) =>
            `<sheet name="${escape(name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31))}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
        )
        .join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      text: `${HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map(
          (_, index) =>
            `<Relationship Id="rId${index + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
        )
        .join(
          '',
        )}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: 'xl/styles.xml', text: STYLES },
    ...sheets.map(({ xml }, index) => ({ name: `xl/worksheets/sheet${index + 1}.xml`, text: xml })),
  ]);
}
