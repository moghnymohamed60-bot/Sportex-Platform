'use client';
import { useTranslations } from 'next-intl';
import { useOptimistic, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Failure } from '@/components/ui/failure';
import { Switch } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import type { Settings } from '@/shared';

const texts = {
  notifyTraining: ['settings.training', 'settings.trainingText'],
  notifyNews: ['settings.news', 'settings.newsText'],
  notifyPayments: ['settings.payments', 'settings.paymentsText'],
  twoStep: ['settings.twoStep', 'settings.twoStepText'],
} as const;

/** Each switch saves at once. It goes back when that did not work. */
export function SettingSwitches({
  settings,
  names,
}: {
  settings: Settings;
  names: (keyof Settings)[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const { run, error } = useAction();
  const [, start] = useTransition();
  const [shown, show] = useOptimistic(settings, (now, change: Partial<Settings>) => ({
    ...now,
    ...change,
  }));
  return (
    <div>
      <div className="divide-y divide-border">
        {names.map((name) => (
          <Switch
            key={name}
            label={t(texts[name][0])}
            text={t(texts[name][1])}
            checked={shown[name]}
            onChange={(value) =>
              start(async () => {
                show({ [name]: value });
                await run(() => api('PATCH', 'settings', { body: { [name]: value } }));
                start(() => router.refresh());
              })
            }
          />
        ))}
      </div>
      <Failure error={error} />
    </div>
  );
}
