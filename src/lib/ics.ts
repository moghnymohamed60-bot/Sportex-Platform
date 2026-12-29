export interface CalendarEvent {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  place?: string | null;
  text?: string | null;
}
const stamp = (at: string | Date) =>
  new Date(at).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
const escape = (text: string) =>
  text.replace(/[\\;,]/g, (sign) => `\\${sign}`).replace(/\r?\n/g, '\\n');
/** A line may hold 75 bytes. The rest goes on the next line after a space. */
function fold(line: string) {
  const parts = [''];
  for (const letter of line) {
    const last = parts.length - 1;
    if (Buffer.byteLength((parts[last] ?? '') + letter) > 73) parts.push(letter);
    else parts[last] += letter;
  }
  return parts.join('\r\n ');
}

/** A calendar file (RFC 5545) that every calendar program can open. */
export function calendarFile(name: string, events: CalendarEvent[]): Response {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sportex//Club//EN',
    'CALSCALE:GREGORIAN',
    ...events.flatMap(({ id, title, startsAt, endsAt, place, text }) => [
      'BEGIN:VEVENT',
      // The same id again updates the event instead of adding a second one.
      `UID:${id}@sportex`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(startsAt)}`,
      `DTEND:${stamp(endsAt)}`,
      `SUMMARY:${escape(title)}`,
      ...(place ? [`LOCATION:${escape(place)}`] : []),
      ...(text ? [`DESCRIPTION:${escape(text)}`] : []),
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return new Response(`${lines.map(fold).join('\r\n')}\r\n`, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `attachment; filename="${name}.ics"`,
      'cache-control': 'no-store',
    },
  });
}
