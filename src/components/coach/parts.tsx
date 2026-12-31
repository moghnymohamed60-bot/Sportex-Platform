import { useTranslations } from 'next-intl';
import { Card, Chip, Empty, Tabs } from '@/components/ui/parts';
import type { TeamRef } from '@/shared';

/** All that a coach sees about a player's health. */
export function Clearance({ status }: { status: 'CLEARED' | 'MEDICAL_HOLD' }) {
  const t = useTranslations('coach.roster');
  return status === 'CLEARED' ? (
    <Chip>{t('cleared')}</Chip>
  ) : (
    <Chip tone="red">{t('notCleared')}</Chip>
  );
}

/** Shown when a coach has more than one team. */
export function CoachTeams({
  teams,
  current,
  base,
}: {
  teams: TeamRef[];
  current: string | undefined;
  base: string;
}) {
  const t = useTranslations('standings');
  if (teams.length < 2) return null;
  return (
    <Tabs
      label={t('choose')}
      current={current ?? ''}
      items={teams.map(({ id, name }) => ({ key: id, label: name, href: `${base}?team=${id}` }))}
    />
  );
}

export function NoTeam() {
  const t = useTranslations('coach');
  return (
    <Card>
      <Empty icon="users" title={t('noTeam')} text={t('noTeamText')} />
    </Card>
  );
}
