import QRCode from 'qrcode';
import { visitLabel } from './visitors.service';

const escape = (text: string) => text.replace(/[&<>"']/g, (one) => `&#${one.charCodeAt(0)};`);

const page = (title: string, body: string) => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${title}</title>
<style>
@page{margin:24mm 16mm}
body{margin:0;background:#f4f7fb;color:#101b2d;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
main{max-width:360px;margin:32px auto;background:#fff;border:1px solid #dde4ea;border-top:8px solid #c5f135;border-radius:20px;padding:24px;text-align:center}
b{color:#176bff;font-size:22px}h1{font-size:22px;line-height:1.3;margin:16px 0 0}
p{margin:0}.ar{font-size:18px}.day{color:#1257d6;font-weight:600}
svg{width:220px;height:220px;margin:16px auto 0;display:block}
code{font:600 14px ui-monospace,monospace;letter-spacing:.5px}
small{display:block;color:#56647a;font-size:14px;margin-top:16px}
</style><main>${body}</main></html>`;

interface SharedPass {
  code: string;
  club: string;
  name: string;
  nameAr: string | null;
  visitDay: string;
  invitedBy: string;
}

/** What the visitor sees behind the link. It has no birth date, phone or member number. */
export async function passPage(pass: SharedPass): Promise<string> {
  const qr = await QRCode.toString(pass.code, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'M',
  });
  return page(
    'Visitor pass',
    `<b>Sportex</b><p>${escape(pass.club)}</p>
<h1>${escape(pass.name)}</h1>${pass.nameAr ? `<p class="ar" lang="ar" dir="rtl">${escape(pass.nameAr)}</p>` : ''}
${qr}<code>${pass.code}</code>
<p class="day">Valid on ${visitLabel(pass.visitDay)} only</p>
<small>Invited by ${escape(pass.invitedBy)}. Show this code at the gate with your ID. It works once.</small>`,
  );
}

export const endedPage = () =>
  page(
    'Visitor pass',
    '<b>Sportex</b><h1>This pass can’t be used</h1><small>It was used, cancelled, or its day has passed. Ask the member who invited you.</small>',
  );
