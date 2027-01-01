import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';

/** Texts that browser components use in every area. */
const everywhere = [
  ...['common', 'states', 'errors', 'auth', 'fields', 'shell'],
  ...['notifications', 'settings', 'password', 'changePassword', 'memberType'],
];
const areas = {
  start: [],
  entry: ['entry', 'login', 'reset', 'signup', 'code'],
  pay: ['demoPay'],
  member: [
    ...['home', 'relation', 'book', 'checkout', 'register', 'renew', 'family', 'switch'],
    ...['invite', 'pass', 'tripBook', 'recovery', 'photo', 'deleteAccount', 'myData'],
  ],
  coach: ['coach', 'venue', 'session', 'result', 'ordinal', 'standings', 'staff.areas'],
  doctor: [
    'doctor.advice',
    ...[
      ...['questions', 'case', 'severity', 'plan', 'report', 'areas', 'sides', 'cases'],
      ...['stages', 'clearanceStatus'],
    ].map(staff),
  ],
  admin: ['admin', 'staff', 'payments', 'coach.type'],
  gate: ['gate', 'form', 'review'].map(staff),
};

/** Sends the browser the texts of one area. The other pages of the site stay out of it. */
export async function Texts({
  area,
  children,
}: {
  area: keyof typeof areas;
  children: React.ReactNode;
}) {
  const all = await getMessages();
  const messages: Record<string, unknown> = {};
  for (const name of [...everywhere, ...areas[area]]) {
    const [first = '', second] = name.split('.');
    const group = all[first] as Record<string, unknown>;
    messages[first] = second
      ? { ...(messages[first] as object | undefined), [second]: group[second] }
      : group;
  }
  return (
    <NextIntlClientProvider messages={messages as typeof all}>{children}</NextIntlClientProvider>
  );
}

function staff(name: string) {
  return `staff.${name}`;
}
