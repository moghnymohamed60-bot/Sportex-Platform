import 'server-only';
import { excelFile } from './excel';
import { pdfFile } from './pdf';
import type { ReportFile } from './report-file';

export const fileKinds = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};
export const isFileKind = (kind: string): kind is keyof typeof fileKinds => kind in fileKinds;

/** Sends a report as a file. No browser or proxy may keep a copy. */
export async function download(
  report: ReportFile,
  kind: keyof typeof fileKinds,
  name: string,
  firstSheet: string,
) {
  const body = kind === 'pdf' ? await pdfFile(report) : excelFile(report, firstSheet);
  return new Response(new Uint8Array(body), {
    headers: {
      'content-type': fileKinds[kind],
      'content-disposition': `attachment; filename="${name}.${kind}"`,
      'cache-control': 'no-store',
    },
  });
}
