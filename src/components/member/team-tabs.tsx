import { useTranslations } from 'next-intl';
import { Tabs } from '@/components/ui/parts';
import type { TeamRef } from '@/shared';

/** For someone who plays in more than one team. */
export function TeamTabs({
  teams,
  current,
  base,
}: {
  teams: TeamRef[];
  current: string;
  base: string;
}) {
  const t = useTranslations('standings');
  if (teams.length < 2) return null;
  return (
    <Tabs
      label={t('choose')}
      current={current}
      items={teams.map(({ id, name }) => ({ key: id, label: name, href: `${base}?team=${id}` }))}
    />
  );
}
