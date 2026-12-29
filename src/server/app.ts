import 'server-only';
import { config } from './config';
import { prismaClient } from './db';
import { createServices, type Services } from './services';

const store = globalThis as { sportexServices?: Services };

/** The services of the running site, for pages and routes. */
export function services(): Services {
  // In development the code reloads, so the services are made again each time.
  if (process.env.NODE_ENV !== 'production') return createServices(config(), prismaClient());
  return (store.sportexServices ??= createServices(config(), prismaClient()));
}
