import { createRegistrationSchema, reviewQuerySchema, reviewSchema } from '@/shared';
import { forRoles, MINUTE } from '../http/route';

const member = forRoles('MEMBER');
const admin = forRoles('ADMIN');

export const sportRoutes = [
  member.get('/sports', {}, ({ s, actor }) => s.sports.list(actor)),
  member.get('/sports/:id/teams', {}, ({ s, actor, params }) => s.sports.teams(actor, params.id)),
  member.get('/teams/:id/join', {}, ({ s, actor, params }) =>
    s.sports.joinOptions(actor, params.id),
  ),
  // Asking twice gives the request that is already waiting.
  member.post(
    '/registrations',
    { body: createRegistrationSchema, limit: [20, 10 * MINUTE] },
    ({ s, actor, body }) => s.sports.register(actor, body),
  ),
  member.get('/registrations/:id', {}, ({ s, actor, params }) => s.sports.get(actor, params.id)),

  admin.get('/admin/registrations', { query: reviewQuerySchema }, ({ s, actor, query }) =>
    s.sports.reviews(actor, query),
  ),
  admin.post(
    '/admin/registrations/:id/review',
    { body: reviewSchema, status: 200 },
    ({ s, actor, params, body }) => s.sports.review(actor, params.id, body),
  ),
];
