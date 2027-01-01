import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { excelFile, letter } from '@/server/files/excel';
import { pdfFile, written } from '@/server/files/pdf';
import type { ReportFile } from '@/server/files/report-file';
import {
  earnedBy,
  earnedIn,
  grossIn,
  heldAt,
  refundsIn,
  splitBy,
  type Entry,
} from '@/server/operations/finance-rules';
import { comparedWith, growth, movePeriod, periodFrom, periodOn } from '@/shared';

const at = (day: string) => new Date(`${day}T00:00:00Z`);

describe('periods', () => {
  it('names months, quarters and years', () => {
    expect(periodOn('month', '2028-02-10')).toMatchObject({ at: '2028-02', to: '2028-02-29' });
    expect(periodOn('quarter', '2026-12-06')).toEqual({
      by: 'quarter',
      at: '2026-Q4',
      from: '2026-10-01',
      to: '2026-12-31',
    });
    expect(periodOn('year', '2026-12-06')).toMatchObject({ at: '2026', to: '2026-12-31' });
    expect(movePeriod(periodOn('month', '2026-01-31'), -1).at).toBe('2025-12');
    expect(movePeriod(periodOn('quarter', '2026-12-31'), 1).at).toBe('2027-Q1');
  });

  it('never looks into the future', () => {
    const today = '2026-12-06';
    expect(periodFrom({}, today).at).toBe('2026-12');
    expect(periodFrom({ by: 'quarter', at: '2026-Q2' }, today).from).toBe('2026-04-01');
    expect(periodFrom({ by: 'year', at: '2031' }, today).at).toBe('2026');
  });

  it('compares a running period with as many days', () => {
    const running = comparedWith(periodOn('month', '2026-12-06'), '2026-12-06');
    expect(running).toMatchObject({
      running: true,
      until: '2026-12-06',
      previous: { from: '2026-11-01', to: '2026-11-06' },
      lastYear: { from: '2025-12-01', to: '2025-12-06' },
      year: { from: '2026-01-01', to: '2026-12-06' },
    });
    // March has more days than February.
    expect(comparedWith(periodOn('month', '2026-03-01'), '2026-03-30').previous.to).toBe(
      '2026-02-28',
    );
    expect(comparedWith(periodOn('month', '2026-03-01'), '2026-12-06')).toMatchObject({
      running: false,
      previous: { from: '2026-02-01', to: '2026-02-28' },
    });
  });
});

describe('revenue', () => {
  const game: Entry = {
    paidAt: at('2026-11-28'),
    piastres: 10_000,
    refunds: [],
    delivery: { kind: 'AT', at: at('2026-12-03') },
  };
  const year: Entry = {
    paidAt: at('2026-11-20'),
    piastres: 36_500,
    refunds: [],
    delivery: { kind: 'SPREAD', from: at('2026-01-01'), until: at('2027-01-01') },
  };
  const november = { from: at('2026-11-01'), until: at('2026-12-01') };
  const december = { from: at('2026-12-01'), until: at('2027-01-01') };

  it('is earned when the game is played, not when it is paid', () => {
    expect([grossIn([game], november), earnedIn([game], november)]).toEqual([10_000, 0]);
    expect([grossIn([game], december), earnedIn([game], december)]).toEqual([0, 10_000]);
    expect(heldAt([game], december.from)).toBe(10_000);
    expect(heldAt([game], december.until)).toBe(0);
  });

  it('spreads a membership over its days, but not before it is paid', () => {
    expect(earnedBy(year, at('2026-11-19'))).toBe(0);
    expect(earnedIn([year], december)).toBe(3_100);
    expect(earnedBy(year, at('2028-01-01'))).toBe(36_500);
  });

  it('takes refunds back and always balances', () => {
    const back: Entry = { ...game, refunds: [{ at: at('2026-12-10'), piastres: 4_000 }] };
    const all = [back, year];
    expect(earnedIn([back], december)).toBe(6_000);
    for (const span of [november, december]) {
      expect(
        heldAt(all, span.from) + grossIn(all, span) - refundsIn(all, span) - earnedIn(all, span),
      ).toBe(heldAt(all, span.until));
    }
  });

  it('splits an amount to the last piastre', () => {
    expect(splitBy(100, [1, 1, 1])).toEqual([33, 34, 33]);
    expect(splitBy(100, [0, 0])).toEqual([50, 50]);
    expect(splitBy(0, [5])).toEqual([0]);
  });

  it('has no growth from zero', () => {
    expect(growth(5, 0)).toBeNull();
    expect(growth(150, 100)).toBe(0.5);
  });
});

describe('files', () => {
  const file: ReportFile = {
    club: 'Gezira Club',
    title: 'Revenue',
    subtitle: 'December 2026',
    made: 'Made today',
    page: (page, pages) => `Page ${page} of ${pages}`,
    highlights: [{ label: 'Revenue', value: 'EGP 1' }],
    tables: [
      {
        title: 'Statement',
        sheet: 'A/B: a very long name that Excel refuses',
        columns: [
          { label: 'Line', kind: 'text' },
          { label: 'Now', kind: 'money' },
          { label: 'Before', kind: 'money' },
          { label: 'Change', kind: 'money', formula: '$2-$3' },
        ],
        rows: [
          { cells: ['=1+1 <b> ملعب', 10, 4, 6] },
          { cells: ['Two', 5, 9, -4] },
          { cells: ['Total', 15, 13, 2], look: 'total', adds: [0, 1] },
        ],
        bars: { column: 1, labels: ['One', 'Two'] },
      },
    ],
    notes: { title: 'Notes', lines: ['One'] },
  };

  /** Reads a zip file by the list at its end. */
  function unzip(zip: Buffer) {
    const files: Record<string, string> = {};
    let place = zip.readUInt32LE(zip.length - 6);
    for (let left = zip.readUInt16LE(zip.length - 12); left > 0; left--) {
      const size = zip.readUInt32LE(place + 20);
      const long = zip.readUInt16LE(place + 28);
      const start = zip.readUInt32LE(place + 42) + 30 + long;
      files[zip.toString('utf8', place + 46, place + 46 + long)] = inflateRawSync(
        zip.subarray(start, start + size),
      ).toString();
      place += 46 + long;
    }
    return files;
  }

  it('writes an Excel file with formulas and keeps texts as texts', () => {
    const files = unzip(excelFile(file, 'Summary'));
    const sheet = files['xl/worksheets/sheet2.xml'] ?? '';
    expect(files['xl/workbook.xml']).toContain('name="A B  a very long name that Exce"');
    expect(sheet).toContain('<f>B6-C6</f><v>6</v>');
    expect(sheet).toContain('<f>SUM(B6:B7)</f><v>15</v>');
    expect(sheet).toContain('=1+1 &#60;b&#62; ملعب</t>');
    expect(sheet).not.toContain('<f>1+1');
    expect([letter(0), letter(25), letter(26)]).toEqual(['A', 'Z', 'AA']);
  });

  it('writes a PDF file', async () => {
    const pdf = await pdfFile(file);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.subarray(-7).toString()).toContain('%%EOF');
    expect([written(-1234.5, 'money'), written(0, 'money'), written(0.125, 'percent')]).toEqual([
      '(1,234.50)',
      '–',
      '12.5%',
    ]);
  });
});
