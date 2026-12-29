import {
  caseItemSchema,
  casePageSchema,
  caseStage,
  coachPlayersSchema,
  doctorDeskSchema,
  injuryReportSchema,
  medicalCaseSchema,
  nextDone,
  notificationPageSchema,
  type PlanDraft,
  planSchema,
  recoverySchema,
} from '@/shared';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { seedDemo } from '../../prisma/seed/seed.ts';
import { Clock } from '@/server/clock';
import { RecoveryService } from '@/server/medical/recovery.service';
import { createPrismaClient } from '@/server/db/client';
import { type Caller, loginAs, startApp, type TestApp } from './test-app';

const prisma = createPrismaClient(process.env.DATABASE_URL as string);
const password = 'Test#1234';
let app: TestApp;
let clubId: string;
let passwordHash: string;
let coach: Caller;
let doctor: Caller;
let admin: Caller;
let zeina: Caller;

const at = (iso: string) => vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date(iso));
const notices = async (caller: Caller) =>
  (await caller.read('notifications', notificationPageSchema)).items;
const openCase = (caller: Caller, id: string) =>
  caller.read(`doctor/cases/${id}`, medicalCaseSchema);
const recovery = (caller: Caller, member = '') =>
  caller.read(`recovery${member && `?member=${member}`}`, recoverySchema);

const plan = (change: Partial<PlanDraft> = {}): PlanDraft => ({
  title: 'Sprained ankle',
  summary: 'The ligaments of your ankle were stretched.',
  startsOn: '2026-12-05',
  returnOn: '2026-12-26',
  sections: {
    roadmap: [{ title: 'Rest', from: '2026-12-05', to: '2026-12-11' }],
    treatment: [
      { title: 'Ice', timesPerDay: 3 },
      { title: 'Gentle movements', unlocksOn: '2026-12-08' },
    ],
    canDo: ['Walk short distances'],
    avoid: ['Running'],
    checkUp: { at: '2026-12-19T09:00:00.000Z', place: 'Club medical room' },
    contactIf: ['The pain gets worse'],
  },
  ...change,
});

/** A member with a login. With `team`, a player of the coach's team. */
async function person(change: { birthDate?: string; team?: boolean; clubId?: string } = {}) {
  const email = `${randomUUID()}@example.com`;
  const club = change.clubId ?? clubId;
  const fullName = `Person ${email.slice(0, 6)}`;
  const user = await prisma.user.create({
    data: { clubId: club, email, role: 'MEMBER', status: 'ACTIVE', passwordHash },
  });
  const { id } = await prisma.member.create({
    data: {
      clubId: club,
      userId: user.id,
      membershipNo: email.slice(0, 18),
      fullName,
      type: 'MAIN',
      gender: 'FEMALE',
      birthDate: new Date(change.birthDate ?? '1990-04-02'),
      memberSince: new Date('2024-09-01'),
    },
  });
  let playerId = '';
  if (change.team) {
    const { teamId } = await prisma.teamPlayer.findFirstOrThrow({
      where: { member: { fullName: 'Zeina Mahmoud' } },
    });
    const player = await prisma.teamPlayer.create({
      data: { clubId: club, teamId, memberId: id, joinedOn: new Date('2026-09-01') },
    });
    playerId = player.id;
  }
  return { id, fullName, playerId, ...(await loginAs(app, email, password)) };
}
const parentOf = (ownerId: string, memberId: string, relation: 'DAUGHTER' | 'SISTER') =>
  prisma.familyLink.create({ data: { clubId, ownerId, memberId, relation } });

async function reported(playerId: string) {
  const { body } = await coach
    .post(`coach/players/${playerId}/injury`)
    .send({
      bodyArea: 'ANKLE',
      side: 'LEFT',
      painLevel: 6,
      description: 'Landed badly after a rebound.',
      stopTraining: true,
    })
    .expect(201);
  expect(body.status).toBe('MEDICAL_HOLD');
  const report = await prisma.injuryReport.findFirstOrThrow({ where: { playerId } });
  return report.id;
}
/** From the coach's report to an open case with a diagnosis. */
async function diagnosed(playerId: string) {
  const reportId = await reported(playerId);
  const { body } = await doctor.post(`doctor/reports/${reportId}/case`).expect(200);
  await doctor
    .put(`doctor/cases/${body.id}/diagnosis`)
    .send({ diagnosis: 'Left ankle sprain', severity: 'Mild' })
    .expect(200);
  return body.id as string;
}
const send = (id: string, body: object = plan()) =>
  doctor.post(`doctor/cases/${id}/plan/send`).send(body);

beforeAll(async () => {
  passwordHash = await hash(password);
  await seedDemo(prisma, password);
  clubId = (await prisma.club.findFirstOrThrow({ where: { slug: 'gezira' } })).id;
  ({ app } = startApp({ DEMO_NOW: '2026-12-05T09:41:00+02:00' }));
  coach = await loginAs(app, 'ahmed.samir@coach.gezira.club', password);
  doctor = await loginAs(app, 'nour.hassan@doctor.gezira.club', password);
  admin = await loginAs(app, 'admin@gezira.club', password);
  zeina = await loginAs(app, 'zeina.mahmoud@example.com', password);
}, 60_000);
afterEach(() => void vi.restoreAllMocks());
afterAll(async () => {
  await app?.close();
  await prisma.$disconnect();
});

describe('rules', () => {
  it('counts a task up to its number of times, then starts again', () => {
    expect([0, 1, 2, 3].map((done) => nextDone({ timesPerDay: 3 }, done))).toEqual([1, 2, 3, 0]);
    expect([0, 1].map((done) => nextDone({}, done))).toEqual([1, 0]);
  });

  it('names the stage of a case', () => {
    const today = '2026-12-19';
    const sent = { checkUpDay: '2026-12-19', returnOn: '2026-12-26' };
    expect(caseStage({ closed: false, plan: null, today })).toBe('TREATMENT');
    expect(caseStage({ closed: false, plan: sent, today: '2026-12-18' })).toBe('RECOVERY');
    expect(caseStage({ closed: false, plan: sent, today })).toBe('READY_TO_CLEAR');
    expect(caseStage({ closed: false, plan: { ...sent, checkUpDay: null }, today })).toBe(
      'RECOVERY',
    );
    expect(caseStage({ closed: true, plan: sent, today })).toBe('CLOSED');
  });

  it('refuses a plan that nobody could follow', () => {
    const fails = (change: Partial<PlanDraft>) =>
      planSchema.safeParse(plan(change)).error?.issues.map(({ path }) => path.join('.'));
    expect(fails({})).toBeUndefined();
    expect(fails({ title: '', returnOn: '2026-12-01' })).toContain('title');
    const { sections } = plan();
    expect(fails({ sections: { ...sections, treatment: [] } })).toEqual(['sections.treatment']);
    expect(fails({ sections: { ...sections, roadmap: [] } })).toEqual(['sections.roadmap']);
  });
});

it('keeps medical data to the doctor, the player and the parent', async () => {
  const seeded = await prisma.medicalCase.findFirstOrThrow({
    where: { status: 'OPEN', member: { fullName: 'Zeina Mahmoud' } },
  });
  for (const caller of [coach, admin, zeina]) {
    await caller.get('doctor/desk').expect(403);
    await caller.get('doctor/cases').expect(403);
    await caller.get(`doctor/cases/${seeded.id}`).expect(403);
    await caller.get(`doctor/reports/${seeded.injuryReportId}`).expect(403);
    await caller
      .post(`doctor/cases/${seeded.id}/clearance`)
      .send({ status: 'CLEARED' })
      .expect(403);
  }
  for (const caller of [coach, admin, doctor]) await caller.get('recovery').expect(403);

  const other = await prisma.club.create({ data: { name: 'Other', slug: randomUUID() } });
  const email = `${randomUUID()}@example.com`;
  const user = await prisma.user.create({
    data: { clubId: other.id, email, role: 'DOCTOR', status: 'ACTIVE', passwordHash },
  });
  await prisma.staff.create({
    data: {
      clubId: other.id,
      userId: user.id,
      role: 'DOCTOR',
      staffNo: 'D1',
      fullName: 'Dr. Other',
    },
  });
  const outsider = await loginAs(app, email, password);
  await outsider.get(`doctor/cases/${seeded.id}`).expect(404);
  await outsider.get(`doctor/reports/${seeded.injuryReportId}`).expect(404);
  await outsider.post(`doctor/reports/${seeded.injuryReportId}/case`).expect(404);
  await outsider.put(`doctor/cases/${seeded.id}/plan`).send(plan()).expect(404);
  expect((await outsider.read('doctor/desk', doctorDeskSchema)).queue).toEqual([]);
});

it('takes an injury from the report to the clearance', async () => {
  const player = await person({ birthDate: '2012-03-01', team: true });
  const mother = await person();
  const sister = await person();
  await parentOf(mother.id, player.id, 'DAUGHTER');
  await parentOf(sister.id, player.id, 'SISTER');
  const reportId = await reported(player.playerId);

  // The doctor sees the report first in line and opens it.
  const desk = await doctor.read('doctor/desk', doctorDeskSchema);
  const line = desk.queue.find((item) => item.reportId === reportId);
  expect(line).toMatchObject({ stage: 'NEW', caseId: null, clearance: 'MEDICAL_HOLD' });
  expect(desk.counts.newReports).toBeGreaterThan(0);
  const report = await doctor.read(`doctor/reports/${reportId}`, injuryReportSchema);
  expect(report).toMatchObject({ painLevel: 6, coach: 'Ahmed Samir', caseId: null });
  expect(await recovery(player)).toMatchObject({ waiting: true, plan: null });

  // Two taps open one case.
  const opened = await Promise.all(
    [1, 2].map(() => doctor.post(`doctor/reports/${reportId}/case`).expect(200)),
  );
  const id = opened[0]?.body.id as string;
  expect(opened[1]?.body.id).toBe(id);
  expect(await prisma.medicalCase.count({ where: { memberId: player.id } })).toBe(1);

  // A plan needs a diagnosis, and a draft stays with the doctor.
  await send(id).expect(409);
  await doctor
    .put(`doctor/cases/${id}/diagnosis`)
    .send({ diagnosis: 'Left ankle sprain', severity: 'Severe!' })
    .expect(400);
  await doctor
    .put(`doctor/cases/${id}/diagnosis`)
    .send({ diagnosis: 'Left ankle sprain', severity: 'Mild' })
    .expect(200);
  await doctor
    .put(`doctor/cases/${id}/plan`)
    .send(plan({ title: '' }))
    .expect(200);
  expect(await recovery(player)).toMatchObject({ waiting: true, plan: null });
  await send(id, plan({ title: '' })).expect(400);
  await send(id).expect(200);
  const sent = await openCase(doctor, id);
  expect(sent).toMatchObject({ draft: null, stage: 'RECOVERY', plan: { readBy: [] } });

  // The player and the mother hear about it. The sister may not read it.
  for (const caller of [player, mother]) {
    const [notice] = await notices(caller);
    expect(notice).toMatchObject({
      type: 'RECOVERY_PLAN',
      deepLink: `/recovery?member=${player.id}`,
    });
    expect(`${notice?.title} ${notice?.body}`).not.toMatch(/ankle|sprain/i);
  }
  expect(await notices(sister)).toEqual([]);
  await sister.get(`recovery?member=${player.id}`).expect(404);
  expect((await recovery(mother)).memberId).toBe(player.id);
  const read = await recovery(player);
  const planId = read.plan?.id as string;
  expect(read).toMatchObject({
    waiting: false,
    clearance: { status: 'MEDICAL_HOLD' },
    plan: { diagnosis: 'Left ankle sprain', done: [0, 0], acknowledgedAt: null },
  });

  // Tasks of today
  const task = (index: number, done: number) =>
    player.put(`recovery/plans/${planId}/tasks/${index}`).send({ done });
  await task(0, 2).expect(204);
  await task(0, 4).expect(400);
  await task(1, 1).expect(409);
  await task(7, 1).expect(404);
  expect((await recovery(player)).plan?.done).toEqual([2, 0]);
  at('2026-12-08T10:00:00+02:00');
  expect((await recovery(player)).plan?.done).toEqual([0, 0]);
  await task(1, 1).expect(204);
  await sister.put(`recovery/plans/${planId}/tasks/0`).send({ done: 1 }).expect(404);

  // The player confirms once, and the doctor sees it.
  await Promise.all(
    [1, 2].map(() => player.post(`recovery/plans/${planId}/acknowledge`).expect(204)),
  );
  await sister.post(`recovery/plans/${planId}/acknowledge`).expect(404);
  expect((await recovery(player)).plan?.acknowledgedAt).toBe('2026-12-08T08:00:00.000Z');
  expect((await openCase(doctor, id)).plan?.readBy).toEqual([
    { name: player.fullName, at: '2026-12-08T08:00:00.000Z' },
  ]);

  // The mother asks and the doctor answers.
  await mother
    .post(`recovery/plans/${planId}/questions`)
    .send({ question: 'Can she swim?' })
    .expect(204);
  expect((await notices(doctor))[0]).toMatchObject({ deepLink: `/doctor/cases/${id}` });
  const [question] = (await openCase(doctor, id)).questions;
  expect(question).toMatchObject({ askedBy: mother.fullName, answer: null });
  const answer = () =>
    doctor.post(`doctor/questions/${question?.id}/answer`).send({ answer: 'Not this week.' });
  await answer().expect(204);
  await answer().expect(409);
  expect((await recovery(player)).plan?.questions[0]).toMatchObject({
    answer: 'Not this week.',
    answeredBy: 'Dr. Nour Hassan',
  });

  // On the day of the check-up the doctor clears the player.
  at('2026-12-19T12:00:00+02:00');
  expect((await openCase(doctor, id)).stage).toBe('READY_TO_CLEAR');
  const clearance = (status: string) =>
    doctor.post(`doctor/cases/${id}/clearance`).send({ status }).expect(200);
  await clearance('CLEARED');
  const roster = await coach.read('coach/players', coachPlayersSchema);
  expect(roster.players.find((one) => one.id === player.playerId)?.status).toBe('CLEARED');
  expect((await notices(coach))[0]).toMatchObject({
    title: `${player.fullName} is cleared to train`,
    deepLink: `/coach/players/${player.playerId}`,
  });
  expect(await recovery(player)).toMatchObject({
    plan: null,
    clearance: { status: 'CLEARED' },
    past: [{ diagnosis: 'Left ankle sprain', doctor: 'Dr. Nour Hassan' }],
  });
  await player.put(`recovery/plans/${planId}/tasks/0`).send({ done: 1 }).expect(404);
  await send(id).expect(409);
  const closed = await doctor.read('doctor/cases?state=CLOSED', casePageSchema);
  expect(closed.items.map(({ caseId }) => caseId)).toContain(id);

  // Asking twice tells nobody twice. A hold opens the case again.
  const before = (await notices(coach)).length;
  await clearance('CLEARED');
  expect(await notices(coach)).toHaveLength(before);
  await clearance('MEDICAL_HOLD');
  expect((await openCase(doctor, id)).clearance.status).toBe('MEDICAL_HOLD');
  expect((await notices(coach))[0]?.title).toBe(`${player.fullName} is on medical hold`);
});

it('never changes a plan that was sent', async () => {
  const player = await person({ team: true });
  const id = await diagnosed(player.playerId);
  await send(id).expect(200);
  const first = (await recovery(player)).plan;
  await player.post(`recovery/plans/${first?.id}/acknowledge`).expect(204);
  await doctor
    .put(`doctor/cases/${id}/plan`)
    .send(plan({ title: 'New plan' }))
    .expect(200);
  expect((await recovery(player)).plan?.title).toBe('Sprained ankle');
  at('2026-12-06T10:00:00+02:00');
  await send(id, plan({ title: 'New plan' })).expect(200);
  const second = (await recovery(player)).plan;
  expect(second).toMatchObject({ title: 'New plan', acknowledgedAt: null });
  expect(second?.id).not.toBe(first?.id);
  expect(await prisma.recoveryPlan.count({ where: { medicalCaseId: id } })).toBe(2);
});

it('closes the plan of a child to the parent on the 18th birthday', async () => {
  const [child, mother] = [
    await person({ birthDate: '2008-12-07', team: true }),
    await person({ birthDate: '1975-01-01' }),
  ];
  await parentOf(mother.id, child.id, 'DAUGHTER');
  const id = await diagnosed(child.playerId);
  await send(id).expect(200);
  expect((await recovery(mother, child.id)).plan).not.toBeNull();
  at('2026-12-07T10:00:00+02:00');
  await mother.get(`recovery?member=${child.id}`).expect(404);
  expect((await recovery(mother)).people).toHaveLength(1);
  const before = (await notices(mother)).length;
  await doctor.post(`doctor/cases/${id}/clearance`).send({ status: 'CLEARED' }).expect(200);
  expect(await notices(mother)).toHaveLength(before);
});

it('reminds of the check-up once, on the day before', async () => {
  const player = await person({ team: true });
  await send(await diagnosed(player.playerId)).expect(200);
  const count = async () =>
    (await notices(player)).filter(({ title }) => title === 'Your check-up is coming up').length;
  const remind = () => app.get(RecoveryService).remind();
  at('2026-12-18T10:00:00+02:00');
  await remind();
  expect(await count()).toBe(0);
  at('2026-12-18T12:00:00+02:00');
  await Promise.all([remind(), remind()]);
  await remind();
  expect(await count()).toBe(1);
  expect((await notices(player))[0]?.body).toBe('Tomorrow at 11:00 AM, Club medical room');
});

it('logs every read, also of the person themselves', async () => {
  const player = await person({ team: true });
  const id = await diagnosed(player.playerId);
  await send(id).expect(200);
  const reads = (entity: string, entityId: string) =>
    prisma.auditLog.count({ where: { action: 'MEDICAL_READ', entity, entityId } });
  const before = await reads('medical_case', id);
  await openCase(doctor, id);
  expect(await reads('medical_case', id)).toBe(before + 1);
  const planId = (await recovery(player)).plan?.id as string;
  expect(await reads('recovery_plan', planId)).toBe(1);
  await doctor.get('doctor/desk').expect(200);
  const list = await prisma.auditLog.findFirstOrThrow({
    where: { entity: 'medical_list' },
    orderBy: { id: 'desc' },
  });
  expect((list.detail as { cases: string[] }).cases).toContain(id);
});

it('shows the doctor an earlier injury of the same place', async () => {
  const player = await person({ team: true });
  const first = await diagnosed(player.playerId);
  await doctor.post(`doctor/cases/${first}/clearance`).send({ status: 'CLEARED' }).expect(200);
  await prisma.injuryReport.updateMany({
    where: { playerId: player.playerId },
    data: { happenedAt: new Date('2026-10-01T10:00:00Z') },
  });
  const second = await prisma.injuryReport.create({
    data: {
      clubId,
      playerId: player.playerId,
      coachId: (await prisma.staff.findFirstOrThrow({ where: { role: 'COACH' } })).id,
      bodyArea: 'ANKLE',
      side: 'LEFT',
      painLevel: 3,
      description: 'Again.',
      happenedAt: new Date('2026-12-04T10:00:00Z'),
    },
  });
  const { body } = await doctor.post(`doctor/reports/${second.id}/case`).expect(200);
  expect(medicalCaseSchema.parse(body).history).toMatchObject([{ id: first, sameArea: true }]);
  const page = await doctor.read('doctor/cases?limit=1', casePageSchema);
  expect(page.items).toHaveLength(1);
  expect(caseItemSchema.parse(page.items[0]).caseId).toBe(body.id);
  const next = await doctor.read(`doctor/cases?limit=1&cursor=${page.next}`, casePageSchema);
  expect(next.items[0]?.caseId).not.toBe(body.id);
});
