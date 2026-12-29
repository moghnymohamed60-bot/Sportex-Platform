export type Engine = 'mysql' | 'postgresql';

/** The database address decides the engine. XAMPP's MariaDB uses mysql:// too. */
export function engineOf(url: string): Engine {
  if (url.startsWith('mysql://')) return 'mysql';
  if (/^postgres(ql)?:\/\//.test(url)) return 'postgresql';
  throw new Error('DATABASE_URL must start with mysql:// (XAMPP) or postgresql://');
}
