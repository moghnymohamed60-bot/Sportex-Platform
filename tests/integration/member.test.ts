import {
  announcementPageSchema,
  dashboardSchema,
  homeSchema,
  myDataSchema,
  notificationPageSchema,
  profileSchema,
  scheduleSchema,
  servicesSchema,
  standingsSchema,
} from '@/shared';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { z } from 'zod';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { AccountService } from '@/server/member/account.service';
import { createPrismaClient } from '@/server/db/client';
import { type FakeStorage, startApp, request, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
let app: TestApp;
let files: FakeStorage;
let clubId: string;
let passwordHash: string;
let haya: Caller;

let lastIp = 0;
type Caller = Awaited<ReturnType<typeof login>>;
/** Logs in from its own address, so rate limits do not mix. */
async function login(email: string) {
  const ip = `10.2.0.${++lastIp}`;
  const server = app;
  const { cookie } = await request(server)
    .post('/api/v1/auth/login')
    .set('X-Forwarded-For', ip)
    .send({ email, password })
    .expect(200);
  const send = (method: 'get' | 'post' | 'put' | 'patch' | 'delete') => (path: string) =>
    request(server)[method](`/api/v1/${path}`).set('X-Forwarded-For', ip).set('Cookie', cookie);
  return {
    get: send('get'),
    post: send('post'),
    put: send('put'),
    patch: send('patch'),
    delete: send('delete'),
    /** Reads a page and checks it against the schema the app uses. */
    read: async <T extends z.ZodType>(path: string, schema: T): Promise<z.output<T>> =>
      schema.parse((await send('get')(path).expect(200)).body),
  };
}

let lastNo = 0;
async function newMember(data: object = {}) {
  const email = `${randomUUID()}@example.com`;
  const user = await prisma.user.create({
    data: { clubId, email, role: 'MEMBER', status: 'ACTIVE', passwordHash },
  });
  const member = await prisma.member.create({
    data: {
      clubId,
      userId: user.id,
      membershipNo: `M${++lastNo}`,
      fullName: 'Test Member',
      email,
      phone: '01000000000',
      type: 'AFFILIATE',
      gender: 'FEMALE',
      birthDate: new Date('1998-10-02'),
      memberSince: new Date('2024-09-01'),
      ...data,
    },
  });
  return { user, member, email };
}

beforeAll(async () => {
  await seedDemo(prisma, password);
  clubId = (await prisma.club.findUniqueOrThrow({ where: { slug: 'gezira' } })).id;
  passwordHash = await hash(password);
  ({ app, files } = startApp({ DEMO_NOW: '2026-12-05T09:41:00+02:00' }));
  haya = await login('haya.tanany@example.com');
}, 60_000);
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

it('shows Home with news, events and the training of today and tomorrow', async () => {
  const home = await haya.read('home', homeSchema);
  expect(home).toMatchObject({ today: '2026-12-05', memberNo: '204518', unread: 3 });
  expect(home.teams.map((team) => team.name)).toEqual(['Basketball U16']);
  expect(home.stories.map((story) => story.tag)).toEqual(['Swimming', 'Courts', 'Membership']);
  expect(home.stories[0]?.imageId).toBe('news-swimming');
  expect(home.latest?.title).toBe('Family Sports Day');
  expect(home.events.map((event) => event.title)).toEqual([
    'Family Sports Day',
    'Squash Open Tournament',
    'Junior Swimming Gala',
  ]);
  expect(home.sessions.map((s) => s.title)).toEqual(['Technical training']);
  expect(home.tomorrow.map((s) => s.type)).toEqual(['GYM', 'COURT']);
});

it('counts the live club data on the Services page', async () => {
  expect(await haya.read('services', servicesSchema)).toMatchObject({
    courtSports: ['Padel', 'Football'],
    tripsThisMonth: 6,
    membershipEndsOn: '2027-11-30',
    family: ['Ahmed Tanany', 'Mona Adel', 'Salma Tanany'],
    newStories: 3,
  });
});

it('gives the Saturday to Friday week that holds the day, with the match from the fixtures', async () => {
  const week = await haya.read('schedule', scheduleSchema);
  expect(week.days.map((d) => d.day)).toEqual([
    '2026-12-05',
    '2026-12-06',
    '2026-12-07',
    '2026-12-08',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
  ]);
  expect(week.days.map((d) => d.sessions.length)).toEqual([1, 2, 1, 2, 1, 2, 1]);
  expect(week.days[6]?.sessions[0]).toMatchObject({
    type: 'MATCH',
    match: { opponent: 'Ahly U16', venue: 'HOME' },
  });
  expect(await haya.read('schedule?day=2026-12-11', scheduleSchema)).toMatchObject({
    days: week.days,
  });
  const before = await haya.read('schedule?day=2026-12-04', scheduleSchema);
  expect(before.days[6]?.day).toBe('2026-12-04');
  await haya.get('schedule?day=2026-13-40').expect(400);
});

it('calculates the dashboard from attendance and match records', async () => {
  const { player } = await haya.read('dashboard', dashboardSchema);
  expect(player).toMatchObject({
    fullName: 'Haya Tanany',
    position: 'Point guard',
    shirtNo: 10,
    attendance: { attended: 47, total: 50, percent: 94 },
    averageRating: 81,
    ratingChange: { points: 5, since: '2026-11-01' },
  });
  expect(player?.attendance.months.map((m) => `${m.attended}/${m.total}`)).toEqual([
    '14/15',
    '15/16',
    '15/16',
    '3/3',
  ]);
  expect(player?.ratings.map((r) => r.percent)).toEqual([74, 78, 80, 82, 84, 86]);
  expect(player?.skills?.items[0]).toEqual({ name: 'attacking', percent: 84, change: 6 });
  expect(player?.lastGames.map((g) => [g.points, g.assists])).toEqual([
    [18, 4],
    [20, 5],
    [9, 3],
    [11, 4],
    [13, 3],
  ]);
  expect(player?.feedback?.coach).toBe('Ahmed Samir');
  expect(player?.upNext.map((s) => s.title)).toEqual([
    'Technical training',
    'Gym: Lower body',
    'Court: Attack tactics',
  ]);
});

it('builds the standings page from the league table and results', async () => {
  const { league } = await haya.read('standings', standingsSchema);
  expect(league?.table.find((row) => row.own)).toMatchObject({
    position: 3,
    won: 7,
    lost: 3,
    points: 14,
    difference: 64,
    pointsFor: 712,
    pointsAgainst: 648,
  });
  expect(league?.nextMatch).toMatchObject({
    opponent: 'Ahly U16',
    round: 11,
    lastMeeting: { scoreFor: 62, scoreAgainst: 68, venue: 'HOME' },
  });
  expect(league?.results.map((r) => r.topScorer?.name)).toEqual([
    'Haya Tanany',
    'Haya Tanany',
    'Sondos Khaled',
    'Yara Fathy',
    'Haya Tanany',
  ]);
  expect(league?.scorers.map((s) => s.points)).toEqual([71, 63, 48, 47, 31, 29, 26, 15]);
  expect(league?.scorers.filter((s) => s.you).map((s) => s.name)).toEqual(['Haya Tanany']);
});

it('works for a member without a team, and hides teams they do not play in', async () => {
  const omar = await login('omar.khalil@example.com');
  expect((await omar.read('dashboard', dashboardSchema)).player).toBeNull();
  expect((await omar.read('standings', standingsSchema)).league).toBeNull();
  expect((await omar.read('schedule', scheduleSchema)).days.flatMap((d) => d.sessions)).toEqual([]);
  const [team] = (await haya.read('home', homeSchema)).teams;
  await omar.get(`dashboard?team=${team?.id}`).expect(404);
  await omar.get(`standings?team=${team?.id}`).expect(404);
  await haya.get(`standings?team=${team?.id}`).expect(200);
});

it('keeps member pages closed to staff and to other clubs', async () => {
  const coach = await login('ahmed.samir@coach.gezira.club');
  for (const path of ['home', 'services', 'schedule', 'dashboard', 'standings', 'members/me']) {
    expect((await coach.get(path)).status, path).toBe(403);
  }
  const other = await prisma.club.create({ data: { name: 'Other', slug: randomUUID() } });
  const { email } = await newMember();
  const user = await prisma.user.update({ where: { email }, data: { clubId: other.id } });
  await prisma.member.updateMany({ where: { userId: user.id }, data: { clubId: other.id } });
  const outsider = await login(email);
  const [news] = (await haya.read('announcements', announcementPageSchema)).items;
  expect((await outsider.read('announcements', announcementPageSchema)).items).toEqual([]);
  await outsider.get(`announcements/${news?.id}`).expect(404);
  await haya.get(`announcements/${news?.id}`).expect(200);
});

it('lists announcements in pages, without drafts, removed or scheduled ones', async () => {
  const author = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@gezira.club' } });
  const base = { clubId, authorId: author.id, body: 'x' };
  await prisma.announcement.createMany({
    data: [
      { ...base, title: 'Draft' },
      { ...base, title: 'Scheduled', publishedAt: new Date('2026-12-07') },
      { ...base, title: 'Removed', publishedAt: new Date('2026-12-01'), deletedAt: new Date() },
    ],
  });
  const first = await haya.read('announcements?limit=4', announcementPageSchema);
  const second = await haya.read(
    `announcements?limit=4&cursor=${first.next}`,
    announcementPageSchema,
  );
  expect(second.next).toBeNull();
  expect([...first.items, ...second.items].map((item) => item.title)).toEqual([
    'Family Sports Day',
    'Squash Open Tournament',
    'Junior Swimming Gala',
    'Summer swimming academy registration is open',
    'Tennis courts reopen after renovation',
    'Annual membership renewal reminder',
  ]);
});

it('marks only your own notifications as read', async () => {
  const { user, email } = await newMember();
  const create = () =>
    prisma.notification.create({
      data: { clubId, userId: user.id, type: 'TRAINING', title: 'a', body: 'b' },
    });
  const one = await create();
  await create();
  const mine = await login(email);
  const list = () => mine.read('notifications', notificationPageSchema);
  expect((await list()).unread).toBe(2);
  await haya.post(`notifications/${one.id}/read`).expect(404);
  await mine.post(`notifications/${one.id}/read`).expect(204);
  expect((await list()).unread).toBe(1);
  await mine.post('notifications/read-all').expect(204);
  expect(await list()).toMatchObject({ unread: 0, items: [{ read: true }, { read: true }] });
  expect((await haya.read('notifications', notificationPageSchema)).unread).toBe(3);
});

it('shows the profile with the age, the family and the club contact', async () => {
  const profile = await haya.read('members/me', profileSchema);
  expect(profile).toMatchObject({ birthDate: '2010-03-14', age: 16, type: 'AFFILIATE' });
  expect(profile.family.map((f) => [f.fullName, f.relation, f.type])).toEqual([
    ['Ahmed Tanany', 'FATHER', 'MAIN'],
    ['Mona Adel', 'MOTHER', 'AFFILIATE'],
    ['Salma Tanany', 'SISTER', 'AFFILIATE'],
  ]);
  const { body } = await haya.get('club').expect(200);
  expect(body.email).toBe('office@gezira.example');
});

it('saves settings and refuses unknown ones', async () => {
  const { email } = await newMember();
  const mine = await login(email);
  const { body } = await mine.patch('settings').send({ notifyNews: false }).expect(200);
  expect(body).toEqual({
    notifyTraining: true,
    notifyNews: false,
    notifyPayments: true,
    twoStep: false,
  });
  await mine.patch('settings').send({ role: 'ADMIN' }).expect(400);
  await mine.patch('settings').send({}).expect(400);
});

it('uses a photo only when the member uploaded it and it is an allowed image', async () => {
  const { email, member } = await newMember();
  const mine = await login(email);
  await mine.post('members/me/photo-upload').send({ contentType: 'text/html' }).expect(400);
  const upload = async () =>
    (await mine.post('members/me/photo-upload').send({ contentType: 'image/png' })).body.key;
  const key = await upload();
  const set = (value: string) => mine.put('members/me/photo').send({ key: value });
  await set(key).expect(422); // nothing uploaded yet
  files.files.set(key, { size: 10, contentType: 'text/html' });
  await set(key).expect(422);
  files.files.set(key, { size: 6 * 1024 * 1024, contentType: 'image/png' });
  await set(key).expect(422);
  files.files.set(key, { size: 10, contentType: 'image/png' });
  await set(key).expect(204);

  const stranger = await login((await newMember()).email);
  await stranger.put('members/me/photo').send({ key }).expect(422);

  const next = await upload();
  files.files.set(next, { size: 10, contentType: 'image/png' });
  await set(next).expect(204);
  expect(files.files.has(key)).toBe(false);
  expect((await mine.read('members/me', profileSchema)).photoUrl).toContain(member.id);
  await mine.delete('members/me/photo').expect(204);
  expect(files.files.has(next)).toBe(false);
});

it('gives a member a copy of their data and of nobody else', async () => {
  const relative = await newMember({ fullName: 'Grown-up Sister' });
  const child = await newMember({ fullName: 'Little Son', birthDate: new Date('2016-04-01') });
  const { email, user, member } = await newMember({ nationalId: '29810020123457' });
  await prisma.familyLink.createMany({
    data: [
      { clubId, ownerId: member.id, memberId: relative.member.id, relation: 'SISTER' },
      { clubId, ownerId: member.id, memberId: child.member.id, relation: 'SON' },
    ],
  });
  const mine = await login(email);
  await mine.post('members/me/export').send({ password: 'wrong' }).expect(403);
  const { body, headers } = await mine.post('members/me/export').send({ password }).expect(200);
  expect(headers.get('cache-control')).toContain('no-store');
  const { people } = myDataSchema.parse(body);
  expect(people.map(({ name }) => name)).toEqual([member.fullName, 'Little Son']);
  expect(people[0]?.sections.details?.[0]).toMatchObject({ nationalId: '29810020123457', email });
  expect(people[0]?.sections.account?.[0]).toMatchObject({ email });
  // The child's login is the child's own.
  expect(people[1]?.sections.account).toBeUndefined();
  expect(JSON.stringify(body)).not.toMatch(/passwordHash|argon2|fileKey|photos\//);
  expect(await prisma.auditLog.count({ where: { actorId: user.id, action: 'MEDICAL_READ' } })).toBe(
    1,
  );

  // A player with a full history, whose draft plans and other people stay out.
  const zeina = await login('zeina.mahmoud@example.com');
  const full = myDataSchema.parse(
    (await zeina.post('members/me/export').send({ password }).expect(200)).body,
  );
  const sections = full.people[0]?.sections;
  expect(sections?.medicalCases?.[0]).toMatchObject({ diagnosis: 'Right ankle sprain, grade 2' });
  expect(sections?.recoveryPlans).toHaveLength(1);
  expect(sections?.attendance?.length).toBeGreaterThan(0);
});

it('closes a deleted account at once and removes personal data after 30 days', async () => {
  const { email, user, member } = await newMember({ nationalId: '29810020123456' });
  const relative = await newMember();
  await prisma.familyLink.create({
    data: { clubId, ownerId: relative.member.id, memberId: member.id, relation: 'SISTER' },
  });
  const court = await prisma.court.findFirstOrThrow({ where: { clubId } });
  const startsAt = new Date('2026-12-20T15:00:00Z');
  const booking = await prisma.booking.create({
    data: {
      clubId,
      courtId: court.id,
      memberId: member.id,
      status: 'CONFIRMED',
      startsAt,
      hours: [startsAt.toISOString()],
      endsAt: new Date('2026-12-20T16:00:00Z'),
      pricePiastres: 1,
      depositPiastres: 1,
      bookingSlots: { create: { clubId, courtId: court.id, startsAt } },
    },
    include: { bookingSlots: true },
  });
  const mine = await login(email);
  await mine.post('members/me/delete').send({ password: 'wrong' }).expect(403);
  await mine.get('home').expect(200);
  await mine.post('members/me/delete').send({ password }).expect(204);
  await mine.get('home').expect(401);
  await request(app)
    .post('/api/v1/auth/login')
    .set('X-Forwarded-For', '10.2.9.9')
    .send({ email, password })
    .expect(401);
  expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toMatchObject({
    status: 'CANCELLED',
  });
  expect(await prisma.bookingSlot.count({ where: { bookingId: booking.id } })).toBe(0);

  const account = app.get(AccountService);
  const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  expect(await account.anonymiseDue(inDays(29))).toBe(0);
  expect((await prisma.member.findUniqueOrThrow({ where: { id: member.id } })).email).toBe(email);
  expect(await account.anonymiseDue(inDays(31))).toBe(1);
  expect(await account.anonymiseDue(inDays(31))).toBe(0);

  const after = await prisma.member.findUniqueOrThrow({ where: { id: member.id } });
  expect(after).toMatchObject({
    fullName: 'Deleted member',
    email: null,
    phone: null,
    nationalId: null,
    userId: null,
  });
  expect(after.birthDate.toISOString()).toContain('1998-01-01');
  expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).email).not.toBe(email);
  expect(await prisma.familyLink.count({ where: { memberId: member.id } })).toBe(0);
});
