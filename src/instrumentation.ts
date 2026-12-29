/** Runs once when the server starts, so wrong settings stop it with a clear message. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { config } = await import('./server/config');
  config();
  const { services } = await import('./server/app');
  const { startJobs } = await import('./server/jobs');
  startJobs(services());
}
