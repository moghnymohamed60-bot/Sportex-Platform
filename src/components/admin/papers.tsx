'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Card, Empty, Notice } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import { documentTypes, type SwitchReviewDetail } from '@/shared';
import { Review } from './review';

const checks = ['readable', 'names', 'dates'] as const;

/** The papers of one request beside the answer. Approving needs every check. */
export function Papers({ request }: { request: SwitchReviewDetail }) {
  const t = useTranslations('staff.switches');
  const names = useTranslations('staff.documents');
  const router = useRouter();
  const [shown, setShown] = useState(0);
  const [checked, setChecked] = useState<string[]>([]);
  const [broken, setBroken] = useState(false);
  const { files, member, status } = request;
  const file = files[shown];
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
      <Card
        title={t('papers')}
        note={t('papersNote', { count: files.length, total: documentTypes.length })}
      >
        {file ? (
          <>
            <div className="grid min-h-64 place-items-center rounded-xl bg-bg p-3">
              {file.mimeType === 'application/pdf' ? (
                <a
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClass('primary', 'lg')}
                >
                  <Icon name="file" />
                  {t('openPdf')}
                </a>
              ) : broken ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setBroken(false);
                    router.refresh();
                  }}
                >
                  {t('reload')}
                </Button>
              ) : (
                // The signed address changes, so the image optimiser has nothing to keep.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={file.url}
                  src={file.url}
                  alt={names(file.type)}
                  onError={() => setBroken(true)}
                  className="max-h-120 max-w-full rounded-lg object-contain"
                />
              )}
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {files.map(({ id, type }, index) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={index === shown}
                    onClick={() => {
                      setBroken(false);
                      setShown(index);
                    }}
                    className={cx(
                      'flex min-h-14 w-full items-center gap-2 rounded-xl border px-3 py-2 text-start text-xs font-semibold',
                      index === shown ? 'border-blue bg-tint' : 'border-border hover:border-blue',
                    )}
                  >
                    <Icon name="file" className="size-5 shrink-0" />
                    {names(type)}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Empty icon="file" title={t('noPapers')} />
        )}
      </Card>
      {status === 'PENDING' ? (
        <Card title={t('checkTitle')} note={t('checkPapers')}>
          {checks.map((key) => (
            <Checkbox
              key={key}
              label={t(`checks.${key}`)}
              checked={checked.includes(key)}
              onChange={({ target }) =>
                setChecked(
                  target.checked ? [...checked, key] : checked.filter((one) => one !== key),
                )
              }
            />
          ))}
          <div className="my-4">
            <Notice>{t('effect')}</Notice>
          </div>
          <Review
            path={`admin/switch-requests/${request.id}/review`}
            name={member.fullName}
            approve={t('approve')}
            approved={t('approved', { name: member.fullName })}
            refused={t('refused')}
            blocked={checked.length < checks.length}
            confirm={{
              title: t('approveTitle', { name: member.fullName }),
              text: t('effect'),
            }}
            size="lg"
          />
        </Card>
      ) : (
        <Card title={t(status === 'APPROVED' ? 'APPROVED' : 'REJECTED')}>
          <p className="text-sm text-steel">{request.note ?? t('noNote')}</p>
        </Card>
      )}
    </div>
  );
}
