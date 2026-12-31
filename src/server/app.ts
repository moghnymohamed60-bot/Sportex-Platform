import 'server-only';
import { processStart } from './clock';
import { config } from './config';
import { prismaClient } from './db';
import { createServices, type Services } from './services';

// Not on globalThis: pages and routes are bundled apart, each with its own copy of every
// class. A shared service would throw an AppError that `instanceof` does not recognise.
let made: Services | undefined;

/** The services of the running site, for pages and routes. */
export function services(): Services {
  const create = () => createServices(config(), prismaClient(), {}, processStart());
  // In development the code reloads, so the services are made again each time.
  if (process.env.NODE_ENV !== 'production') return create();
  return (made ??= create());
}
