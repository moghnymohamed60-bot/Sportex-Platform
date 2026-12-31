import {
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
