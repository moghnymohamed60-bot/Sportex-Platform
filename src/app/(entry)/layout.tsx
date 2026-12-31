import { redirect } from 'next/navigation';
import { Texts } from '@/components/texts';
import { HOME } from '@/lib/areas';
import { viewer } from '@/server/page';

/** Nobody who is logged in needs these pages. */
export default async function EntryLayout({ children }: { children: React.ReactNode }) {
  const actor = await viewer();
  if (actor) redirect(HOME[actor.role]);
  return <Texts area="entry">{children}</Texts>;
}
