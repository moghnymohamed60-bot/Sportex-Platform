'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Leaves the splash after the logo was shown. The link on the page works without this. */
export function ToLogin() {
  const router = useRouter();
  useEffect(() => {
    router.prefetch('/login');
    const timer = setTimeout(() => router.replace('/login'), 1400);
    return () => clearTimeout(timer);
  }, [router]);
  return null;
}
