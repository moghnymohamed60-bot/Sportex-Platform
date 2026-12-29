import type { useTranslations } from 'next-intl';
import type { MyData } from '@/shared';

const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escape = (text: string) => text.replace(/[&<>"']/g, (sign) => entities[sign] ?? sign);
const words = (key: string) =>
  key.charAt(0).toUpperCase() + key.slice(1).replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);
/** MEDICAL_HOLD reads better as Medical hold. Names and numbers stay as they are. */
const readable = (value: string) =>
  /^[A-Z]+(_[A-Z0-9]+)*$/.test(value) && value.length > 3
    ? value.charAt(0) + value.slice(1).toLowerCase().replaceAll('_', ' ')
    : value;

type Rows = MyData['people'][number]['sections'][string];

/** A page of its own that opens in every browser and can be printed. */
export function myDataHtml(data: MyData, t: ReturnType<typeof useTranslations<never>>): string {
  const show = (value: Rows[number][string]) =>
    value === null || value === undefined
      ? ''
      : typeof value === 'boolean'
        ? t(value ? 'myData.yes' : 'myData.no')
        : readable(String(value));
  const text = (key: string, fallback: string) => escape(t.has(key) ? t(key) : words(fallback));
  const name = (key: string) => text(`myData.fields.${key}`, key);
  const cell = (row: Rows[number], key: string) => `<td dir="auto">${escape(show(row[key]))}</td>`;
  const table = (rows: Rows) => {
    // Columns that nobody filled in are left out.
    const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter((key) =>
      rows.some((row) => show(row[key]) !== ''),
    );
    const [only] = rows;
    // One long row reads better from top to bottom.
    return only && rows.length === 1 && keys.length > 6
      ? `<table>${keys.map((key) => `<tr><th>${name(key)}</th>${cell(only, key)}</tr>`).join('')}</table>`
      : `<table><thead><tr>${keys.map((key) => `<th>${name(key)}</th>`).join('')}</tr></thead>${rows
          .map((row) => `<tr>${keys.map((key) => cell(row, key)).join('')}</tr>`)
          .join('')}</table>`;
  };
  const people = data.people.map(
    (person) =>
      `<h1>${escape(person.name)}</h1>${Object.entries(person.sections)
        .filter(([, rows]) => rows.length)
        .map(([key, rows]) => `<h2>${text(`myData.sections.${key}`, key)}</h2>${table(rows)}`)
        .join('')}<p>${escape(t('myData.empty'))}</p>`,
  );
  const made = t('myData.created', { date: data.createdAt.slice(0, 10), club: data.club });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(t('myData.title'))}</title><style>
body{font:14px/1.45 Cairo,Arial,sans-serif;color:#10182d;margin:28px auto;max-width:1000px;padding:0 16px}
h1{font-size:22px;margin:32px 0 0;border-bottom:3px solid #176bff}
h2{font-size:15px;margin:20px 0 6px;color:#1257d6;break-after:avoid}
p{color:#56647a;margin:16px 0 0}
table{width:100%;border-collapse:collapse}
tr{break-inside:avoid}
th,td{padding:4px 8px 4px 0;border-bottom:1px solid #dde4ea;text-align:start;vertical-align:top;overflow-wrap:break-word}
th{font-size:12px;font-weight:600;color:#56647a}
</style></head><body><p>${escape(made)}</p>${people.join('')}</body></html>`;
}
