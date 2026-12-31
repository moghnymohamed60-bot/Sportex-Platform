'use client';
import { Problem } from '@/components/shell/problem';

export default function StaffError({ retry }: { error: Error; retry: () => void }) {
  return <Problem retry={retry} />;
}
