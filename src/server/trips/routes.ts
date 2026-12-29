import { createTripBookingSchema, findPassengerSchema, payBookingSchema } from '@/shared';
import { forRoles, MINUTE } from '../http/route';

const member = forRoles('MEMBER');

export const tripRoutes = [
  member.get('/trips', {}, ({ s, actor }) => s.trips.list(actor)),
  member.get('/trips/:id', {}, ({ s, actor, params }) => s.trips.details(actor, params.id)),
  // Looks up one member by number, so the limit keeps people from reading the member list.
  member.post(
    '/trips/:id/passengers',
    { body: findPassengerSchema, limit: [20, 10 * MINUTE], status: 200 },
    ({ s, actor, params, body }) => s.trips.findPassenger(actor, params.id, body),
  ),
  member.post(
    '/trips/:id/bookings',
    { body: createTripBookingSchema, limit: [20, 10 * MINUTE], idempotent: true },
    ({ s, actor, params, body, key }) => s.trips.book(actor, params.id, body, key),
  ),
  member.get('/trip-bookings/:id', {}, ({ s, actor, params }) => s.trips.get(actor, params.id)),
  member.post(
    '/trip-bookings/:id/pay',
    { body: payBookingSchema, limit: [20, 10 * MINUTE], idempotent: true },
    ({ s, actor, params, body, key }) => s.trips.pay(actor, params.id, body, key),
  ),
  member.post('/trip-bookings/:id/cancel', { status: 200 }, ({ s, actor, params }) =>
    s.trips.cancel(actor, params.id),
  ),
];
