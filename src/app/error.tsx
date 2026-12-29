'use client';
import { Problem } from '@/components/shell/problem';

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <main className="mx-auto max-w-2xl p-4">
      <Problem retry={retry} />
    </main>
  );
}
