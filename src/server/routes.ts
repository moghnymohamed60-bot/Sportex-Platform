import { adminRoutes } from './admin/routes';
import { authRoutes } from './auth/routes';
import { bookingRoutes } from './bookings/routes';
import { coachRoutes } from './coach/routes';
import type { Route } from './http/route';
import { medicalRoutes } from './medical/routes';
import { memberRoutes } from './member/routes';
import { membershipRoutes } from './membership/routes';
import { paymentRoutes } from './payments/routes';
import { sportRoutes } from './sports/routes';
import { fileRoutes } from './storage/routes';
import { tripRoutes } from './trips/routes';
import { visitorRoutes } from './visitors/routes';

/** Everything the browser can call under /api/v1. */
export const routes: Route[] = [
  ...authRoutes,
  ...memberRoutes,
  ...bookingRoutes,
  ...tripRoutes,
  ...sportRoutes,
  ...membershipRoutes,
  ...visitorRoutes,
  ...coachRoutes,
  ...medicalRoutes,
  ...adminRoutes,
  ...paymentRoutes,
  ...fileRoutes,
];
