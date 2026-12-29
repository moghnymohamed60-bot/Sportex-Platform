'use client';
import { useCallback, useRef, useState } from 'react';

/** Runs one request at a time and keeps what went wrong. A second press while busy does nothing. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const running = useRef(false);

  const run = useCallback(async <T>(work: () => Promise<T>): Promise<{ data: T } | null> => {
    if (running.current) return null;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      return { data: await work() };
    } catch (problem) {
      setError(problem);
      return null;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  return { run, busy, error, setError };
}
