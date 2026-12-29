import {
  createVisitorSchema,
  denyVisitorSchema,
  gateCodeSchema,
  reviewSchema,
  visitorReviewQuerySchema,
} from '@/shared';
import { forRoles, MINUTE } from '../http/route';

const member = forRoles('MEMBER');
const admin = forRoles('ADMIN');
const gate = forRoles('GATE', 'ADMIN');

export const visitorRoutes = [
  member.get('/visitors', {}, ({ s, actor }) => s.visitors.list(actor)),
  member.post(
    '/visitors',
    { body: createVisitorSchema, limit: [20, 10 * MINUTE] },
    ({ s, actor, body }) => s.visitors.create(actor, body),
  ),
  member.get('/visitors/:id', {}, ({ s, actor, params }) => s.visitors.get(actor, params.id)),
  member.post('/visitors/:id/cancel', { status: 200 }, ({ s, actor, params }) =>
    s.visitors.cancel(actor, params.id),
  ),

  admin.get('/admin/visitors', { query: visitorReviewQuerySchema }, ({ s, actor, query }) =>
    s.visitors.reviews(actor, query),
  ),
  admin.post(
    '/admin/visitors/:id/review',
    { body: reviewSchema, status: 200 },
    ({ s, actor, params, body }) => s.visitors.review(actor, params.id, body),
  ),

  // Shows who the pass is for. It can still be used after this.
  gate.post('/gate/passes/check', { body: gateCodeSchema, status: 200 }, ({ s, actor, body }) =>
    s.visitors.check(actor, body.code),
  ),
  gate.post('/gate/passes/enter', { body: gateCodeSchema, status: 200 }, ({ s, actor, body }) =>
    s.visitors.enter(actor, body.code),
  ),
  gate.post('/gate/passes/deny', { body: denyVisitorSchema }, ({ s, actor, body }) =>
    s.visitors.deny(actor, body),
  ),
  gate.get('/gate/entries', {}, ({ s, actor }) => s.visitors.entries(actor)),
];
