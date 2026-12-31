import {
  attendanceQuerySchema,
  coachPlanQuerySchema,
  createSessionSchema,
  placesQuerySchema,
  recordResultSchema,
  reportInjurySchema,
  requestEquipmentSchema,
  saveSeasonPlanSchema,
  saveAnalyticsSchema,
  saveAttendanceSchema,
  teamQuerySchema,
} from '@/shared';
import { forRoles, MINUTE } from '../http/route';

const TEN_MINUTES = 10 * MINUTE;
const coach = forRoles('COACH');

/** What a coach sees and changes, for the teams they coach. No medical details pass here. */
export const coachRoutes = [
  coach.get('/coach/home', { query: teamQuerySchema }, ({ s, actor, query }) =>
    s.plans.home(actor, query.team),
  ),
  coach.get('/coach/plan', { query: coachPlanQuerySchema }, ({ s, actor, query }) =>
    s.plans.plan(actor, query.team, query.day),
  ),
  coach.post(
    '/coach/sessions',
    { body: createSessionSchema, limit: [60, TEN_MINUTES] },
    ({ s, actor, body }) => s.plans.addSession(actor, body),
  ),
  coach.get('/coach/sessions/:id', {}, ({ s, actor, params }) => s.plans.session(actor, params.id)),
  coach.put(
    '/coach/sessions/:id',
    { body: createSessionSchema, limit: [60, TEN_MINUTES] },
    ({ s, actor, params, body }) => s.plans.changeSession(actor, params.id, body),
  ),
  coach.delete('/coach/sessions/:id', {}, ({ s, actor, params }) =>
    s.plans.cancelSession(actor, params.id),
  ),
  coach.get('/coach/season', { query: teamQuerySchema }, ({ s, actor, query }) =>
    s.seasons.forCoach(actor, query.team),
  ),
  coach.put(
    '/coach/season',
    { body: saveSeasonPlanSchema, limit: [60, TEN_MINUTES] },
    ({ s, actor, body }) => s.seasons.savePlan(actor, body),
  ),
  coach.get('/coach/places', { query: placesQuerySchema }, ({ s, actor, query }) =>
    s.plans.places(actor, query),
  ),
  coach.get('/coach/attendance', { query: attendanceQuerySchema }, ({ s, actor, query }) =>
    s.attendance.sheet(actor, query.team, query.session),
  ),
  coach.put(
    '/coach/sessions/:id/attendance',
    { body: saveAttendanceSchema, limit: [60, TEN_MINUTES] },
    ({ s, actor, params, body }) => s.attendance.save(actor, params.id, body),
  ),
  coach.get('/coach/players', { query: teamQuerySchema }, ({ s, actor, query }) =>
    s.players.list(actor, query.team),
  ),
  coach.get('/coach/squad', { query: teamQuerySchema }, ({ s, actor, query }) =>
    s.players.squad(actor, query.team),
  ),
  coach.get('/coach/standings', { query: teamQuerySchema }, ({ s, actor, query }) =>
    s.results.standings(actor, query.team),
  ),
  coach.get('/coach/equipment', {}, ({ s, actor }) => s.equipment.forCoach(actor)),
  coach.post(
    '/coach/equipment/requests',
    { body: requestEquipmentSchema, limit: [30, TEN_MINUTES] },
    ({ s, actor, body }) => s.equipment.request(actor, body),
  ),
  coach.post('/coach/equipment/requests/:id/cancel', { status: 200 }, ({ s, actor, params }) =>
    s.equipment.cancel(actor, params.id),
  ),
  coach.get('/coach/players/:id', {}, ({ s, actor, params }) => s.players.get(actor, params.id)),
  coach.put(
    '/coach/players/:id/analytics',
    { body: saveAnalyticsSchema, limit: [120, TEN_MINUTES] },
    ({ s, actor, params, body }) => s.players.saveAnalytics(actor, params.id, body),
  ),
  coach.get('/coach/players/:id/injury', {}, ({ s, actor, params }) =>
    s.players.injuryForm(actor, params.id),
  ),
  coach.post(
    '/coach/players/:id/injury',
    { body: reportInjurySchema, limit: [30, TEN_MINUTES] },
    ({ s, actor, params, body }) => s.players.reportInjury(actor, params.id, body),
  ),
  coach.get('/coach/results', { query: teamQuerySchema }, ({ s, actor, query }) =>
    s.results.overview(actor, query.team),
  ),
  coach.get('/coach/matches/:id', {}, ({ s, actor, params }) => s.results.match(actor, params.id)),
  coach.put(
    '/coach/matches/:id/result',
    { body: recordResultSchema, limit: [60, TEN_MINUTES] },
    ({ s, actor, params, body }) => s.results.record(actor, params.id, body),
  ),
];
