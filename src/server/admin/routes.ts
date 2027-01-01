import {
  addWeeklySchema,
  adjustSessionSchema,
  adminWeekQuerySchema,
  changeWeeklySchema,
  clubCancelBookingSchema,
  movePlayerSchema,
  operationsQuerySchema,
  periodQuerySchema,
  remindCoachSchema,
  saveReportSchema,
  saveSeasonSchema,
  saveTeamSchema,
  scheduleMaintenanceSchema,
  seasonQuerySchema,
  weeklyCourtSchema,
  orderEquipmentSchema,
  postNewsSchema,
  rejectRequestSchema,
  saveCourtSchema,
  saveEquipmentSchema,
  savePlanSchema,
  saveTripSchema,
} from '@/shared';
import { forRoles, HOUR } from '../http/route';

const admin = forRoles('ADMIN');

export const adminRoutes = [
  admin.get('/admin/overview', {}, ({ s, actor }) => s.overview.overview(actor)),
  admin.get('/admin/renewals', {}, ({ s, actor }) => s.overview.renewals(actor)),

  admin.get('/admin/courts', {}, ({ s, actor }) => s.facilities.courts(actor)),
  admin.post('/admin/courts', { body: saveCourtSchema }, ({ s, actor, body }) =>
    s.facilities.saveCourt(actor, null, body),
  ),
  admin.put('/admin/courts/:id', { body: saveCourtSchema }, ({ s, actor, params, body }) =>
    s.facilities.saveCourt(actor, params.id, body),
  ),
  admin.get('/admin/plans', {}, ({ s, actor }) => s.facilities.plans(actor)),
  admin.post('/admin/plans', { body: savePlanSchema }, ({ s, actor, body }) =>
    s.facilities.savePlan(actor, null, body),
  ),
  admin.put('/admin/plans/:id', { body: savePlanSchema }, ({ s, actor, params, body }) =>
    s.facilities.savePlan(actor, params.id, body),
  ),
  admin.get('/admin/trips', {}, ({ s, actor }) => s.facilities.tripList(actor)),
  admin.post('/admin/trips', { body: saveTripSchema }, ({ s, actor, body }) =>
    s.facilities.saveTrip(actor, null, body),
  ),
  admin.put('/admin/trips/:id', { body: saveTripSchema }, ({ s, actor, params, body }) =>
    s.facilities.saveTrip(actor, params.id, body),
  ),
  admin.post('/admin/trips/:id/cancel', { status: 200 }, ({ s, actor, params }) =>
    s.facilities.cancelTrip(actor, params.id),
  ),
  admin.get('/admin/equipment', {}, ({ s, actor }) => s.equipment.forAdmin(actor)),
  admin.post('/admin/equipment/items', { body: saveEquipmentSchema }, ({ s, actor, body }) =>
    s.equipment.saveItem(actor, null, body),
  ),
  admin.put(
    '/admin/equipment/items/:id',
    { body: saveEquipmentSchema },
    ({ s, actor, params, body }) => s.equipment.saveItem(actor, params.id, body),
  ),
  admin.post('/admin/equipment/requests/:id/confirm', { status: 200 }, ({ s, actor, params }) =>
    s.equipment.confirm(actor, params.id),
  ),
  admin.post(
    '/admin/equipment/requests/:id/order',
    { body: orderEquipmentSchema, status: 200 },
    ({ s, actor, params, body }) => s.equipment.order(actor, params.id, body.quantity),
  ),
  admin.post('/admin/equipment/requests/:id/receive', { status: 200 }, ({ s, actor, params }) =>
    s.equipment.receive(actor, params.id),
  ),
  admin.post(
    '/admin/equipment/requests/:id/reject',
    { body: rejectRequestSchema, status: 200 },
    ({ s, actor, params, body }) => s.equipment.reject(actor, params.id, body.reason),
  ),
  admin.get('/admin/teams', {}, ({ s, actor }) => s.teams.list(actor)),
  admin.get('/admin/teams/:id', {}, ({ s, actor, params }) => s.teams.team(actor, params.id)),
  admin.put('/admin/teams/:id', { body: saveTeamSchema }, ({ s, actor, params, body }) =>
    s.teams.save(actor, params.id, body),
  ),
  admin.post(
    '/admin/players/:id/move',
    { body: movePlayerSchema, status: 200 },
    ({ s, actor, params, body }) => s.teams.move(actor, params.id, body.teamId),
  ),
  admin.get('/admin/facilities', {}, ({ s, actor }) => s.maintenance.page(actor)),
  admin.post('/admin/maintenance', { body: scheduleMaintenanceSchema }, ({ s, actor, body }) =>
    s.maintenance.schedule(actor, body),
  ),
  admin.delete('/admin/maintenance/:id', {}, ({ s, actor, params }) =>
    s.maintenance.cancel(actor, params.id),
  ),
  admin.post('/admin/bookings/:id/seen', { status: 200 }, ({ s, actor, params }) =>
    s.maintenance.markSeen(actor, params.id),
  ),
  admin.post(
    '/admin/bookings/:id/cancel',
    { body: clubCancelBookingSchema, status: 200 },
    ({ s, actor, params, body }) => s.bookings.cancelByClub(actor, params.id, body.reason),
  ),
  admin.get('/admin/sessions', { query: adminWeekQuerySchema }, ({ s, actor, query }) =>
    s.schedule.week(actor, query),
  ),
  admin.get('/admin/sessions/:id', {}, ({ s, actor, params }) =>
    s.schedule.session(actor, params.id),
  ),
  admin.put('/admin/sessions/:id', { body: adjustSessionSchema }, ({ s, actor, params, body }) =>
    s.schedule.adjust(actor, params.id, body),
  ),
  admin.post('/admin/sessions/:id/cancel', { status: 200 }, ({ s, actor, params }) =>
    s.schedule.cancel(actor, params.id),
  ),
  admin.get('/admin/season', { query: seasonQuerySchema }, ({ s, actor, query }) =>
    s.seasons.page(actor, query),
  ),
  admin.post('/admin/seasons', { body: saveSeasonSchema }, ({ s, actor, body }) =>
    s.seasons.save(actor, null, body),
  ),
  admin.put('/admin/seasons/:id', { body: saveSeasonSchema }, ({ s, actor, params, body }) =>
    s.seasons.save(actor, params.id, body),
  ),
  admin.post('/admin/weekly', { body: addWeeklySchema }, ({ s, actor, body }) =>
    s.seasons.addWeekly(actor, body),
  ),
  admin.put('/admin/weekly/:id/time', { body: changeWeeklySchema }, ({ s, actor, params, body }) =>
    s.seasons.changeWeekly(actor, params.id, body),
  ),
  admin.delete('/admin/weekly/:id', {}, ({ s, actor, params }) =>
    s.seasons.removeWeekly(actor, params.id),
  ),
  admin.put('/admin/weekly/:id', { body: weeklyCourtSchema }, ({ s, actor, params, body }) =>
    s.seasons.moveWeekly(actor, params.id, body.facilityId),
  ),
  admin.post('/admin/season-plans/:id/publish', { status: 200 }, ({ s, actor, params }) =>
    s.seasons.publish(actor, params.id),
  ),
  admin.post(
    '/admin/season-plans/remind',
    { body: remindCoachSchema, limit: [20, HOUR], status: 200 },
    ({ s, actor, body }) => s.seasons.remind(actor, body),
  ),
  admin.get('/admin/finance', { query: periodQuerySchema }, ({ s, actor, query }) =>
    s.finance.report(actor, query),
  ),
  admin.get('/admin/reports', { query: operationsQuerySchema }, ({ s, actor, query }) =>
    s.reports.operations(actor, query),
  ),
  admin.post(
    '/admin/reports',
    { body: saveReportSchema, limit: [60, HOUR] },
    ({ s, actor, body }) => s.reports.saveOperations(actor, body),
  ),
  admin.get('/admin/reports/:id', {}, ({ s, actor, params }) => s.reports.report(actor, params.id)),
  // Every post reaches each member, so an accident can't send hundreds.
  admin.post(
    '/admin/announcements',
    { body: postNewsSchema, limit: [20, HOUR] },
    ({ s, actor, body }) => s.facilities.postNews(actor, body),
  ),
  admin.delete('/admin/announcements/:id', {}, ({ s, actor, params }) =>
    s.facilities.removeNews(actor, params.id),
  ),
];
