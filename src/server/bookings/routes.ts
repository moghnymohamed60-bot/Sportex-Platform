import { createBookingSchema, payBookingSchema } from '@/shared';
import { forRoles, MINUTE } from '../http/route';

const member = forRoles('MEMBER');

export const bookingRoutes = [
  member.get('/courts', {}, ({ s, actor }) => s.bookings.courts(actor)),
  member.get('/courts/:id/times', {}, ({ s, actor, params }) => s.bookings.times(actor, params.id)),
  member.post(
    '/bookings',
    { body: createBookingSchema, limit: [20, 10 * MINUTE], idempotent: true },
    ({ s, actor, body, key }) => s.bookings.create(actor, body, key),
  ),
  member.get('/bookings/:id', {}, ({ s, actor, params }) => s.bookings.get(actor, params.id)),
  member.post(
    '/bookings/:id/pay',
    { body: payBookingSchema, limit: [20, 10 * MINUTE], idempotent: true },
    ({ s, actor, params, body, key }) => s.bookings.pay(actor, params.id, body, key),
  ),
  member.post('/bookings/:id/cancel', { status: 200 }, ({ s, actor, params }) =>
    s.bookings.cancel(actor, params.id),
  ),
  member.put('/bookings/:id/players/me', {}, ({ s, actor, params }) =>
    s.bookings.join(actor, params.id),
  ),
  member.delete('/bookings/:id/players/me', {}, ({ s, actor, params }) =>
    s.bookings.leave(actor, params.id),
  ),
];
