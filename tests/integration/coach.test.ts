import {
  attendanceSavedSchema,
  coachAttendanceSchema,
  coachHomeSchema,
  coachMatchSchema,
  coachPlanSchema,
  coachPlayerSchema,
  coachPlayersSchema,
  coachResultsSchema,
  dashboardSchema,
  injuryFormSchema,
  injurySentSchema,
  notificationPageSchema,
  resultSavedSchema,
  scheduleSchema,
  sessionAddedSchema,
  standingsSchema,
} from '@/shared';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { ratingPercent } from '@/server/coach/players.service';
import { Clock } from '@/server/clock';
import { createPrismaClient } from '@/server/db/client';
import { startApp, request, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
const SATURDAY = new Date('2026-12-05T09:41:00+02:00');
let app: TestApp;
let clubId: string;
let passwordHash: string;
let coach: Caller;
let haya: Caller;
let doctor: Caller;

type Caller = Awaited<ReturnType<typeof login>>;
let lastIp = 0;
async function login(email: string) {
  const ip = `10.9.0.${++lastIp}`;
  const server = app;
  const { cookie } = await request(server)
    .post('/api/v1/auth/login')
    .set('X-Forwarded-For', ip)
    .send({ email, password })
    .expect(200);
  const send = (method: 'get' | 'post' | 'put') => (path: string) =>
    request(server)[method](`/api/v1/${path}`).set('X-Forwarded-For', ip).set('Cookie', cookie);
  return {
    get: send('get'),
    post: send('post'),
    put: send('put'),
    read: async <T extends z.ZodType>(path: string, schema: T): Promise<z.output<T>> =>
      schema.parse((await send('get')(path).expect(200)).body),
  };
}
const latestNotice = async (caller: Caller) =>
  (await caller.read('notifications', notificationPageSchema)).items[0];
const roster = async () => (await coach.read('coach/players', coachPlayersSchema)).players;
async function playerNamed(name: string) {
  const found = (await roster()).find((player) => player.name === name);
  if (!found) throw new Error(`${name} is not on the roster`);
  return found;
}
const at = (iso: string) => vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date(iso));

const session = (teamId: string, change: object = {}) => ({
  teamId,
  type: 'COURT',
  title: 'Court: Free throws',
  day: '2026-12-09',
  from: '17:00',
  to: '18:30',
  location: 'Indoor Hall 2',
  drills: [{ name: 'Free throw routine', minutes: 15 }, { name: 'Shooting form' }],
  notify: true,
  ...change,
});
const injury = (change: object = {}) => ({
  bodyArea: 'ANKLE',
  side: 'RIGHT',
  painLevel: 7,
  description: 'SECRET landed on another player’s foot after a rebound.',
  stopTraining: true,
  ...change,
});

beforeAll(async () => {
  passwordHash = await hash(password);
  await seedDemo(prisma, password);
  clubId = (await prisma.club.findFirstOrThrow({ where: { slug: 'gezira' } })).id;
  ({ app } = startApp({ DEMO_NOW: SATURDAY.toISOString() }));
  coach = await login('ahmed.samir@coach.gezira.club');
  haya = await login('haya.tanany@example.com');
  const { user } = await prisma.staff.findFirstOrThrow({
    where: { role: 'DOCTOR' },
    include: { user: true },
  });
  doctor = await login(user.email);
}, 60_000);
afterEach(() => void vi.restoreAllMocks());
afterAll(async () => {
  await app?.close();
  await prisma.$disconnect();
});

/** Another coach of the same club with one player, and a coach of another club. */
async function otherCoach(club = clubId) {
  const email = `${randomUUID()}@example.com`;
  const user = await prisma.user.create({
    data: { clubId: club, email, role: 'COACH', status: 'ACTIVE', passwordHash },
  });
  const staff = await prisma.staff.create({
    data: {
      clubId: club,
      userId: user.id,
      role: 'COACH',
      staffNo: randomUUID().slice(0, 12),
      fullName: 'Other Coach',
    },
  });
  return { staff, ...(await login(email)) };
}

describe('coach home', () => {
  it('shows the numbers of the design', async () => {
    const home = await coach.read('coach/home', coachHomeSchema);
    expect(home).toMatchObject({
      coach: 'Ahmed Samir',
      team: { name: 'Basketball U16' },
      players: 20,
      nextSession: { title: 'Technical training', location: 'Indoor Hall 1' },
      attendancePercent: 92,
      nextMatch: { opponent: 'Ahly U16', opponentShort: 'AH', teamShort: 'SC', round: 11 },
      league: { position: 3, of: 8, won: 7, lost: 3, points: 14, difference: 64 },
    });
    expect((await playerNamed('Alia Hany')).attendancePercent).toBe(97);
    expect(home.onHold).toEqual([
      expect.objectContaining({ name: 'Zeina Mahmoud', since: '2026-12-04T16:00:00.000Z' }),
    ]);
    expect(home.toRecord?.id).toBe(home.nextMatch?.id);
  });

  it('asks for the result of a match that is over', async () => {
    const before = await coach.read('coach/home', coachHomeSchema);
    at('2026-12-12T09:00:00+02:00');
    const home = await coach.read('coach/home', coachHomeSchema);
    expect(home.toRecord?.id).toBe(before.nextMatch?.id);
    expect(home.nextMatch).toBeNull();
    const results = await coach.read('coach/results', coachResultsSchema);
    expect(results.missing.map((match) => match.id)).toEqual([before.nextMatch?.id]);
  });
});

describe('who may use the coach area', () => {
  it('is closed to members and doctors', async () => {
    const [player] = await roster();
    for (const caller of [haya, doctor]) {
      for (const path of ['home', 'plan', 'attendance', 'players', 'results'])
        await caller.get(`coach/${path}`).expect(403);
      await caller.get(`coach/players/${player?.id}`).expect(403);
      await caller.post(`coach/players/${player?.id}/injury`).send(injury()).expect(403);
    }
  });

  it('keeps a coach inside their own teams, also in the same club', async () => {
    const abroad = await prisma.club.create({ data: { name: 'Other', slug: 'other-club' } });
    const [player] = await roster();
    const team = (await coach.read('coach/home', coachHomeSchema)).team?.id as string;
    const { nextMatch } = await coach.read('coach/results', coachResultsSchema);
    const { session: today } = await coach.read('coach/attendance', coachAttendanceSchema);
    for (const other of [await otherCoach(), await otherCoach(abroad.id)]) {
      const home = await other.read('coach/home', coachHomeSchema);
      expect(home).toMatchObject({ team: null, players: 0, league: null });
      await other.get(`coach/home?team=${team}`).expect(404);
      await other.get(`coach/plan?team=${team}`).expect(404);
      await other.get(`coach/players?team=${team}`).expect(404);
      await other.get(`coach/players/${player?.id}`).expect(404);
      await other.get(`coach/players/${player?.id}/injury`).expect(404);
      await other.get(`coach/matches/${nextMatch?.id}`).expect(404);
      await other.post('coach/sessions').send(session(team)).expect(404);
      await other.put(`coach/sessions/${today?.id}/attendance`).send({ marks: [] }).expect(404);
      await other.post(`coach/players/${player?.id}/injury`).send(injury()).expect(404);
      await other
        .put(`coach/matches/${nextMatch?.id}/result`)
        .send({ scoreFor: 1, scoreAgainst: 0, scorers: [] })
        .expect(404);
    }
  });
});

describe('training plan', () => {
  it('shows a new session in the players’ schedule and tells them', async () => {
    const plan = await coach.read('coach/plan', coachPlanSchema);
    expect(plan.days.map(({ day }) => day).at(0)).toBe('2026-12-05');
    expect(plan.days[4]?.sessions.map((s) => s.type)).toEqual(['REST']);
    const teamId = plan.team?.id as string;

    const added = sessionAddedSchema.parse(
      (await coach.post('coach/sessions').send(session(teamId)).expect(201)).body,
    );
    expect(added).toMatchObject({ notified: 20, session: { title: 'Court: Free throws' } });
    const schedule = await haya.read('schedule', scheduleSchema);
    // The new session takes the place of the rest day.
    expect(schedule.days[4]?.sessions.map((s) => s.title)).toEqual(['Court: Free throws']);
    expect(await latestNotice(haya)).toMatchObject({
      type: 'TRAINING',
      title: 'Basketball U16: Court: Free throws',
      body: 'Wed 9 Dec, 5:00 PM, Indoor Hall 2',
      deepLink: '/schedule',
    });
    const clash = await coach
      .post('coach/sessions')
      .send(session(teamId, { from: '18:00', to: '19:00' }))
      .expect(409);
    expect(clash.body.message).toContain('Court: Free throws');
  });

  it('adds a match with its opponent, and says nothing when asked not to', async () => {
    const plan = await coach.read('coach/plan?day=2026-12-15', coachPlanSchema);
    expect(plan.days[0]?.day).toBe('2026-12-12');
    expect(plan.opponents).toHaveLength(7);
    const zamalek = plan.opponents.find(({ name }) => name === 'Zamalek U16');
    const before = await latestNotice(haya);
    const body = session(plan.team?.id as string, {
      type: 'MATCH',
      title: 'Match day: Zamalek U16',
      day: '2026-12-18',
      notify: false,
    });
    await coach.post('coach/sessions').send(body).expect(400);
    const added = sessionAddedSchema.parse(
      (
        await coach
          .post('coach/sessions')
          .send({ ...body, opponentId: zamalek?.id, venue: 'AWAY' })
          .expect(201)
      ).body,
    );
    expect(added).toMatchObject({ notified: 0, session: { match: { opponent: 'Zamalek U16' } } });
    expect(await latestNotice(haya)).toEqual(before);
    const match = await prisma.match.findFirstOrThrow({ where: { sessionId: added.session.id } });
    expect(match).toMatchObject({ round: 12, venue: 'AWAY', status: 'SCHEDULED' });
  });

  it('refuses bad times', async () => {
    const teamId = (await coach.read('coach/plan', coachPlanSchema)).team?.id as string;
    for (const change of [
      { day: '2026-12-04' },
      { from: '18:00', to: '17:00' },
      { from: undefined },
      { location: '' },
    ])
      await coach.post('coach/sessions').send(session(teamId, change)).expect(400);
  });
});

describe('attendance', () => {
  it('saves the list, excuses the player on hold and tells who was absent', async () => {
    const sheet = await coach.read('coach/attendance', coachAttendanceSchema);
    expect(sheet.session?.title).toBe('Technical training');
    expect(sheet.players.filter((p) => p.excused).map((p) => p.name)).toEqual(['Zeina Mahmoud']);
    const before = await playerNamed('Haya Tanany');
    expect(before.attendancePercent).toBe(94);

    const open = sheet.players.filter((p) => !p.excused);
    const marks = open.map((p) => ({
      playerId: p.id,
      status: p.name === 'Haya Tanany' ? 'ABSENT' : 'ATTENDED',
    }));
    const path = `coach/sessions/${sheet.session?.id}/attendance`;
    await coach
      .put(path)
      .send({ marks: marks.slice(1) })
      .expect(400);
    const saved = attendanceSavedSchema.parse(
      (await coach.put(path).send({ marks }).expect(200)).body,
    );
    expect(saved).toMatchObject({ attended: 18, absent: 1, excused: 1 });

    const dashboard = await haya.read('dashboard', dashboardSchema);
    expect(dashboard.player?.attendance).toMatchObject({ attended: 47, total: 51, percent: 92 });
    expect((await playerNamed('Haya Tanany')).attendancePercent).toBe(92);
    // Excused on medical grounds: the percentage does not move.
    expect((await playerNamed('Zeina Mahmoud')).attendancePercent).toBe(82);
    const notice = await latestNotice(haya);
    expect(notice?.title).toBe('You were marked absent');

    // Saving again, now corrected, changes the numbers and sends nothing new.
    await coach.put(path).send({ marks }).expect(200);
    expect((await latestNotice(haya))?.id).toBe(notice?.id);
    await coach
      .put(path)
      .send({ marks: marks.map((mark) => ({ ...mark, status: 'ATTENDED' })) })
      .expect(200);
    expect((await playerNamed('Haya Tanany')).attendancePercent).toBe(94);
    const again = await coach.read('coach/attendance', coachAttendanceSchema);
    expect(again.players.filter((p) => p.mark === 'ATTENDED')).toHaveLength(19);
  });

  it('is not possible before the day, or with someone else’s player', async () => {
    const plan = await coach.read('coach/plan', coachPlanSchema);
    const tomorrow = plan.days[1]?.sessions[0]?.id;
    const marks = (await roster()).map((p) => ({ playerId: p.id, status: 'ATTENDED' }));
    await coach.put(`coach/sessions/${tomorrow}/attendance`).send({ marks }).expect(409);
    const today = plan.days[0]?.sessions[0]?.id;
    marks[0] = { playerId: randomUUID(), status: 'ATTENDED' };
    await coach.put(`coach/sessions/${today}/attendance`).send({ marks }).expect(400);
  });
});

describe('player analytics', () => {
  const stats = {
    minutes: 30,
    points: 18,
    rebounds: 5,
    assists: 6,
    steals: 1,
    turnovers: 3,
    fieldGoalsMade: 7,
    fieldGoalsTried: 12,
    threesMade: 2,
    threesTried: 4,
    freeThrowsMade: 4,
    freeThrowsTried: 5,
  };

  it('turns three marks into a percentage', () => {
    expect(ratingPercent({ effort: 5, skill: 5, teamwork: 5 })).toBe(100);
    expect(ratingPercent({ effort: 3, skill: 4, teamwork: 5 })).toBe(80);
    expect(ratingPercent({ effort: 1, skill: 1, teamwork: 1 })).toBe(20);
  });

  it('shows what the design shows', async () => {
    const { id } = await playerNamed('Alia Hany');
    const alia = await coach.read(`coach/players/${id}`, coachPlayerSchema);
    expect(alia).toMatchObject({
      averageRating: 70,
      health: { status: 'CLEARED', since: '2026-12-01T07:00:00.000Z' },
      lastComment: null,
    });
    expect(alia.rateable).toHaveLength(5);
    const ahly = alia.rateable.find((item) => item.match?.round === 8);
    expect(ahly).toMatchObject({
      match: { opponent: 'Ahly U16', scoreFor: 62, scoreAgainst: 68 },
      stats: { minutes: 18, points: 8, fieldGoalsMade: 3, fieldGoalsTried: 5, threesMade: 2 },
      rating: { effort: 3, skill: 4, teamwork: 5 },
    });
    const zeina = await playerNamed('Zeina Mahmoud');
    const held = await coach.read(`coach/players/${zeina.id}`, coachPlayerSchema);
    expect(held.health).toMatchObject({ status: 'MEDICAL_HOLD', doctor: 'Dr. Nour Hassan' });
    const hayaPage = await coach.read(
      `coach/players/${(await playerNamed('Haya Tanany')).id}`,
      coachPlayerSchema,
    );
    expect(hayaPage).toMatchObject({ averageRating: 81, sessions: 48 });
  });

  it('puts the numbers and the comment on the player’s dashboard', async () => {
    const { id } = await playerNamed('Haya Tanany');
    const page = await coach.read(`coach/players/${id}`, coachPlayerSchema);
    const last = page.rateable[0];
    expect(last?.match).toMatchObject({ opponent: 'Smouha U16', scoreFor: 72 });
    const body = {
      sessionId: last?.sessionId,
      stats,
      rating: { effort: 5, skill: 5, teamwork: 5 },
      comment: 'Good decisions on the pick-and-roll.',
    };
    const path = `coach/players/${id}/analytics`;
    await coach.put(path).send(body).expect(200);
    const { player } = await haya.read('dashboard', dashboardSchema);
    expect(player?.feedback).toMatchObject({ body: body.comment, coach: 'Ahmed Samir' });
    expect(player?.lastGames[0]).toMatchObject({ points: 18, assists: 6 });
    expect(player?.ratings.at(-1)?.percent).toBe(100);
    expect(await latestNotice(haya)).toMatchObject({
      type: 'COACH_COMMENT',
      title: 'Ahmed Samir left you feedback',
      deepLink: '/dashboard',
    });
    // The points are also on the scorers’ list.
    const standings = await haya.read('standings', standingsSchema);
    expect(standings.league?.results[0]?.topScorer).toEqual({ name: 'Haya Tanany', points: 18 });

    // The team scored 72 and the other scorers have 54.
    const over = await coach
      .put(path)
      .send({ ...body, stats: { ...stats, points: 19 } })
      .expect(400);
    expect(over.body.message).toContain('at most 18 points');
    await coach
      .put(path)
      .send({ ...body, stats: { ...stats, threesMade: 8, threesTried: 8 } })
      .expect(400);
    await coach.put(path).send({ sessionId: last?.sessionId }).expect(400);
  });

  it('rates today’s session once it has begun', async () => {
    const { id } = await playerNamed('Mayar Ashraf');
    const { session: today } = await coach.read('coach/attendance', coachAttendanceSchema);
    const path = `coach/players/${id}/analytics`;
    const rating = { effort: 4, skill: 3, teamwork: 5 };
    await coach.put(path).send({ sessionId: today?.id, rating }).expect(409);
    at('2026-12-05T10:40:00+02:00');
    await coach.put(path).send({ sessionId: today?.id, stats, rating }).expect(409);
    await coach.put(path).send({ sessionId: today?.id, rating }).expect(200);
    const page = await coach.read(`coach/players/${id}`, coachPlayerSchema);
    expect(page.rateable.at(-1)).toMatchObject({ title: 'Technical training', rating });
    expect(page.averageRating).toBe(77);
  });
});

describe('injury report', () => {
  it('reaches the doctor, puts the player on hold and hides the details from the coach', async () => {
    at('2026-12-05T10:40:00+02:00');
    const { id } = await playerNamed('Alia Hany');
    const form = await coach.read(`coach/players/${id}/injury`, injuryFormSchema);
    expect(form.doctor).toBe('Dr. Nour Hassan');
    expect(form.moments[0]).toMatchObject({
      title: 'Technical training',
      at: '2026-12-05T08:40:00.000Z',
    });
    const body = { ...injury(), sessionId: form.moments[0]?.sessionId };
    const path = `coach/players/${id}/injury`;
    await coach
      .post(path)
      .send({ ...body, side: undefined })
      .expect(400);
    await coach
      .post(path)
      .send({ ...body, happenedAt: '2026-12-06T10:00:00.000Z' })
      .expect(400);

    // Two taps on Send make one report.
    const answers = await Promise.all([1, 2].map(() => coach.post(path).send(body)));
    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409]);
    const sent = answers.find((answer) => answer.status === 201);
    expect(injurySentSchema.parse(sent?.body)).toMatchObject({
      doctor: 'Dr. Nour Hassan',
      status: 'MEDICAL_HOLD',
    });

    const reports = await prisma.injuryReport.findMany({ where: { playerId: id } });
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ status: 'SENT', painLevel: 7, bodyArea: 'ANKLE' });
    expect(await latestNotice(doctor)).toMatchObject({
      type: 'MEDICAL',
      title: 'New injury report',
    });
    expect(
      await prisma.auditLog.count({
        where: { action: 'INJURY_REPORTED', entityId: reports[0]?.id },
      }),
    ).toBe(1);

    // Everything the coach can open, searched for what only the doctor may know.
    const plan = await coach.read('coach/plan', coachPlanSchema);
    expect(plan.team).not.toBeNull();
    const zeina = await playerNamed('Zeina Mahmoud');
    for (const page of [
      'coach/home',
      'coach/players',
      'coach/attendance',
      `coach/players/${id}`,
      `coach/players/${id}/injury`,
      `coach/players/${zeina.id}`,
      `coach/players/${zeina.id}/injury`,
      'notifications',
    ]) {
      const { text } = await coach.get(page).expect(200);
      expect(text).not.toMatch(/SECRET|sprain|diagnos|painLevel|bodyArea|ankle|severity/i);
    }
    expect(await playerNamed('Alia Hany')).toMatchObject({ status: 'MEDICAL_HOLD' });
    const home = await coach.read('coach/home', coachHomeSchema);
    expect(home.onHold.map((hold) => hold.name)).toEqual(['Alia Hany', 'Zeina Mahmoud']);

    // She was hurt during this session, so it still counts. From the next one she is excused.
    const now = await coach.read('coach/attendance', coachAttendanceSchema);
    expect(now.players.find((p) => p.id === id)?.excused).toBe(false);
    at('2026-12-06T17:10:00+02:00');
    const next = await coach.read('coach/attendance', coachAttendanceSchema);
    expect(next.players.find((p) => p.id === id)?.excused).toBe(true);
  });

  it('can be sent without stopping training', async () => {
    const { id } = await playerNamed('Tala Osama');
    const { body } = await coach
      .post(`coach/players/${id}/injury`)
      .send(injury({ bodyArea: 'BACK', side: undefined, stopTraining: false }))
      .expect(201);
    expect(body.status).toBe('CLEARED');
    expect((await playerNamed('Tala Osama')).status).toBe('CLEARED');
    expect(await prisma.injuryReport.count({ where: { playerId: id } })).toBe(1);
  });
});

describe('match results', () => {
  it('updates the standings, the dashboard and the scorers', async () => {
    const before = await coach.read('coach/results', coachResultsSchema);
    const id = before.nextMatch?.id;
    expect(before).toMatchObject({
      league: { name: 'Basketball U16 League', season: '2026/27', position: 3 },
      nextMatch: { opponent: 'Ahly U16', round: 11, venue: 'HOME' },
      missing: [],
    });
    expect(before.results).toHaveLength(10);
    const form = await coach.read(`coach/matches/${id}`, coachMatchSchema);
    expect(form).toMatchObject({ rule: { win: 2, draw: 1, loss: 0 }, scorers: [] });
    const [hayaId, alia, yasmin] = ['Haya Tanany', 'Alia Hany', 'Yasmin Nader'].map(
      (name) => form.players.find((p) => p.name === name)?.id as string,
    );
    const result = {
      scoreFor: 70,
      scoreAgainst: 64,
      scorers: [
        { playerId: hayaId, points: 18 },
        { playerId: alia, points: 14 },
        { playerId: yasmin, points: 12 },
      ],
      playerOfMatchId: hayaId,
      note: 'Strong defence in the last quarter.',
    };
    const path = `coach/matches/${id}/result`;
    await coach
      .put(path)
      .send({ ...result, scoreFor: 40 })
      .expect(400);
    await coach
      .put(path)
      .send({ ...result, scorers: [{ playerId: randomUUID(), points: 2 }] })
      .expect(400);

    const saved = resultSavedSchema.parse((await coach.put(path).send(result).expect(200)).body);
    expect(saved.league).toMatchObject({ won: 8, lost: 3, points: 16, difference: 70 });
    const { league } = await haya.read('standings', standingsSchema);
    expect(league?.table.find((row) => row.own)).toMatchObject({ won: 8, points: 16 });
    expect(league?.table.find((row) => row.name === 'Ahly U16')).toMatchObject({ lost: 2 });
    expect(league?.results[0]).toMatchObject({
      scoreFor: 70,
      topScorer: { name: 'Haya Tanany', points: 18 },
    });
    const { player } = await haya.read('dashboard', dashboardSchema);
    expect(player?.lastGames[0]).toMatchObject({ opponent: 'Ahly U16', points: 18 });
    expect(await latestNotice(haya)).toMatchObject({
      type: 'MATCH',
      title: 'Won 70–64 vs Ahly U16',
      body: 'Strong defence in the last quarter.',
    });

    // A correction replaces the result; it does not count twice.
    const fixed = await coach
      .put(path)
      .send({ ...result, scoreFor: 60, scorers: [{ playerId: alia, points: 14 }] })
      .expect(200);
    expect(fixed.body.league).toMatchObject({ won: 7, lost: 4, points: 14 });
    const after = await haya.read('dashboard', dashboardSchema);
    expect(after.player?.lastGames[0]).toMatchObject({ scoreFor: 60, points: 0 });
    expect((await latestNotice(haya))?.title).toBe('Corrected: Lost 60–64 vs Ahly U16');
  });
});
