'use client';
import { useTranslations } from 'next-intl';
import { Select, TextField } from '@/components/ui/field';
import { number } from '@/lib/form';
import { type AdminTeam, movePlayerSchema, saveTeamSchema } from '@/shared';
import { DialogButton, SaveForm, useSave } from './save-form';

export function TeamButton({
  team,
  coaches,
}: {
  team: AdminTeam;
  coaches: { id: string; name: string }[];
}) {
  const t = useTranslations('admin.teams');
  return (
    <DialogButton
      variant="outline"
      className="w-full"
      title={t('change')}
      label={t('change')}
      form={(close) => <TeamForm team={team} coaches={coaches} close={close} />}
    />
  );
}

function TeamForm({
  team,
  coaches,
  close,
}: {
  team: AdminTeam;
  coaches: { id: string; name: string }[];
  close: () => void;
}) {
  const t = useTranslations('admin.teams');
  const common = useTranslations('common');
  const { form, errors, send } = useSave({
    schema: saveTeamSchema,
    values: { coachId: team.coach?.id ?? '', capacity: String(team.capacity) },
    toInput: (values) => ({
      coachId: values.coachId || null,
      capacity: number(values.capacity),
    }),
    method: 'PUT',
    path: `admin/teams/${team.id}`,
    done: t('saved'),
    then: close,
  });
  return (
    <SaveForm send={send} label={common('save')} cancel={close}>
      <Select label={t('coach')} error={errors.coachId?.message} {...form.register('coachId')}>
        <option value="">{t('noCoach')}</option>
        {coaches.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>
      <TextField
        type="number"
        min={Math.max(team.players, 1)}
        max={200}
        label={t('capacity')}
        error={errors.capacity?.message}
        {...form.register('capacity')}
      />
    </SaveForm>
  );
}

export function MoveButton({
  player,
  teams,
}: {
  player: { id: string; name: string };
  teams: { id: string; name: string; free: number }[];
}) {
  const t = useTranslations('admin.teams');
  return (
    <DialogButton
      variant="outline"
      disabled={!teams.length}
      title={t('moveOne', { name: player.name })}
      label={t('move')}
      aria-label={t('moveOne', { name: player.name })}
      form={(close) => <MoveForm player={player} teams={teams} close={close} />}
    />
  );
}

function MoveForm({
  player,
  teams,
  close,
}: {
  player: { id: string; name: string };
  teams: { id: string; name: string; free: number }[];
  close: () => void;
}) {
  const t = useTranslations('admin.teams');
  const { form, errors, send } = useSave({
    schema: movePlayerSchema,
    values: { teamId: '' },
    path: `admin/players/${player.id}/move`,
    done: t('moved'),
    then: close,
  });
  return (
    <SaveForm send={send} label={t('move')} cancel={close}>
      <Select label={t('to')} error={errors.teamId && t('choose')} {...form.register('teamId')}>
        <option value="">{t('choose')}</option>
        {teams.map(({ id, name, free }) => (
          <option key={id} value={id} disabled={!free}>
            {t('free', { name, count: free })}
          </option>
        ))}
      </Select>
    </SaveForm>
  );
}
