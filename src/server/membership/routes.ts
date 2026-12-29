import {
  addFamilySchema,
  createRenewalSchema,
  findFamilySchema,
  payRenewalSchema,
  reviewQuerySchema,
  reviewSchema,
  uploadDocumentSchema,
} from '@/shared';
import { forRoles, HOUR, MINUTE } from '../http/route';

const member = forRoles('MEMBER');
const admin = forRoles('ADMIN');
const TEN_MINUTES = 10 * MINUTE;

export const membershipRoutes = [
  member.get('/membership', {}, ({ s, actor }) => s.membership.overview(actor)),
  member.get('/membership/switch', {}, ({ s, actor }) => s.switches.state(actor)),
  member.post(
    '/membership/switch/documents',
    { body: uploadDocumentSchema, limit: [40, TEN_MINUTES] },
    ({ s, actor, body }) => s.switches.startUpload(actor, body),
  ),
  member.post(
    '/membership/switch/documents/:id/uploaded',
    { limit: [40, TEN_MINUTES], status: 200 },
    ({ s, actor, params }) => s.switches.finishUpload(actor, params.id),
  ),
  // Asking twice gives the request that is already waiting.
  member.post('/membership/switch', { limit: [10, TEN_MINUTES], status: 200 }, ({ s, actor }) =>
    s.switches.submit(actor),
  ),
  member.get('/renewals/options', {}, ({ s, actor }) => s.membership.options(actor)),
  member.post(
    '/renewals',
    { body: createRenewalSchema, limit: [20, TEN_MINUTES], idempotent: true },
    ({ s, actor, body, key }) => s.membership.create(actor, body, key),
  ),
  member.get('/renewals/:id', {}, ({ s, actor, params }) => s.membership.get(actor, params.id)),
  member.post(
    '/renewals/:id/pay',
    { body: payRenewalSchema, limit: [20, TEN_MINUTES], idempotent: true },
    ({ s, actor, params, body, key }) => s.membership.pay(actor, params.id, body, key),
  ),

  admin.post('/admin/renewals/:id/received', {}, ({ s, actor, params }) =>
    s.membership.receivedAtClub(actor, params.id),
  ),
  admin.get('/admin/switch-requests', { query: reviewQuerySchema }, ({ s, actor, query }) =>
    s.switches.reviews(actor, query),
  ),
  admin.get('/admin/switch-requests/:id', {}, ({ s, actor, params }) =>
    s.switches.reviewDetail(actor, params.id),
  ),
  admin.post(
    '/admin/switch-requests/:id/review',
    { body: reviewSchema, status: 200 },
    ({ s, actor, params, body }) => s.switches.review(actor, params.id, body),
  ),

  // Few tries, because a birth date can be guessed.
  member.get('/family', {}, ({ s, actor }) => s.family.list(actor)),
  member.post(
    '/family/find',
    { body: findFamilySchema, limit: [10, HOUR], status: 200 },
    ({ s, actor, body }) => s.family.find(actor, body),
  ),
  member.post('/family', { body: addFamilySchema, limit: [10, HOUR] }, ({ s, actor, body }) =>
    s.family.add(actor, body),
  ),
  member.get('/family/:id', {}, ({ s, actor, params }) => s.family.record(actor, params.id)),
  member.delete('/family/:id', {}, ({ s, actor, params }) => s.family.remove(actor, params.id)),
];
