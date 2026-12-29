'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Loads the page's data again until the payment has an answer. */
export function RefreshWhileWaiting() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
