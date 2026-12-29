export function createLogger(name: string) {
  const write =
    (level: 'info' | 'warn' | 'error') =>
    (message: string, details?: string): void =>
      console[level](`[${name}] ${message}${details ? `\n${details}` : ''}`);
  return { log: write('info'), warn: write('warn'), error: write('error') };
}
