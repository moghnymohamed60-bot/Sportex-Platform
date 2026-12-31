'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { Checkbox } from '@/components/ui/field';
import { Card, Chip, Facts, IconTile, Meter, Notice } from '@/components/ui/parts';
import { api, ApiError, sendFile } from '@/lib/api';
import { cx } from '@/lib/cx';
import { useAction } from '@/lib/use-action';
import {
  documentFileTypes,
  documentTypes,
  maxDocumentBytes,
  type DocumentType,
  type DocumentUpload,
  type MemberDocument,
  type MembershipSwitch,
} from '@/shared';

const groups = [
  ['yours', documentTypes.slice(0, 4)],
  ['father', documentTypes.slice(4, 6)],
  ['mother', documentTypes.slice(6, 8)],
] as const;

export function SwitchForm({
  documents,
  type,
}: {
  documents: MemberDocument[];
  type: MembershipSwitch['type'];
}) {
  const t = useTranslations('switch');
  const memberType = useTranslations('memberType');
  const router = useRouter();
  const { run, busy, error } = useAction();
  const [agreed, setAgreed] = useState(false);
  const count = documents.length;
  const total = documentTypes.length;
  const all = t('ofAll', { count, total });
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
      <Card title={t('required')} note={t('requiredText')}>
        <div className="space-y-6">
          {groups.map(([group, types]) => (
            <section key={group} aria-labelledby={group}>
              <h3 id={group} className="mb-3 font-bold">
                {t(`groups.${group}`)}
              </h3>
              <ul className="grid gap-3 sm:grid-cols-2">
                {types.map((one) => (
                  <DocumentTile
                    key={one}
                    type={one}
                    name={
                      group === 'yours'
                        ? t(`types.${one}`)
                        : `${t(`groups.${group}`)}: ${t(`types.${one}`)}`
                    }
                    label={t(`types.${one}`)}
                    document={documents.find((document) => document.type === one)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Card>
      <Card title={t('summary')} className="lg:sticky lg:top-24">
        <div className="space-y-4">
          <Facts
            items={[
              [t('current'), memberType(type)],
              [t('new'), memberType('MAIN')],
              [t('documents'), all],
            ]}
          />
          <Meter value={(count / total) * 100} label={`${t('documents')}: ${all}`} tone="bg-lime" />
          <Notice>{t('note')}</Notice>
          <Checkbox
            label={t('confirm')}
            checked={agreed}
            onChange={(event) => setAgreed(event.target.checked)}
          />
          <Failure error={error} overrides={{ FILE_INVALID: t('fileInvalid') }} />
          <Button
            size="cta"
            className="w-full"
            busy={busy}
            disabled={count < total || !agreed}
            onClick={async () => {
              if (!(await run(() => api('POST', 'membership/switch')))) return;
              router.refresh();
              window.scrollTo(0, 0);
            }}
          >
            {t('submit')}
          </Button>
          {(count < total || !agreed) && (
            <p className="text-center text-xs text-steel">{t('incomplete')}</p>
          )}
        </div>
      </Card>
    </div>
  );
}

function DocumentTile({
  type,
  name,
  label,
  document,
}: {
  type: DocumentType;
  /** With the parent it belongs to, for people who hear the page. */
  name: string;
  label: string;
  document?: MemberDocument;
}) {
  const t = useTranslations('switch');
  const id = useId();
  const router = useRouter();
  const { run, busy, error } = useAction();
  const send = async (file: File) => {
    const done = await run(async () => {
      if (!documentFileTypes.includes(file.type as never) || file.size > maxDocumentBytes) {
        throw new ApiError('FILE_INVALID', 'Not a file that can be used.');
      }
      const upload = await api<DocumentUpload>('POST', 'membership/switch/documents', {
        body: { type, fileName: file.name.slice(-150), contentType: file.type },
      });
      await sendFile(upload.target, file);
      await api('POST', `membership/switch/documents/${upload.id}/uploaded`);
    });
    if (done) router.refresh();
  };
  return (
    <li
      className={cx(
        'rounded-xl border bg-white p-4',
        document ? 'border-blue' : 'border-dashed border-steel',
      )}
    >
      <div className="flex items-start gap-3">
        <IconTile icon="file" tone={document ? 'lime' : 'blue'} />
        <div className="min-w-0 grow">
          <Chip tone={document ? 'lime' : 'grey'}>
            {document ? `✓ ${t('attached')}` : t('missing')}
          </Chip>
          <p className="mt-1 font-semibold">{label}</p>
          <p className="truncate text-xs text-steel">
            {document
              ? t('file', {
                  name: document.fileName,
                  size: Math.max(0.1, document.sizeBytes / 1024 / 1024).toFixed(1),
                })
              : t('files')}
          </p>
        </div>
      </div>
      <div className="mt-3">
        <input
          id={id}
          type="file"
          accept={documentFileTypes.join()}
          disabled={busy}
          aria-label={t(document ? 'replaceOf' : 'uploadOf', { document: name })}
          className="peer sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // The same file can be chosen again after a mistake.
            event.target.value = '';
            if (file) void send(file);
          }}
        />
        <label
          htmlFor={id}
          className={cx(
            buttonClass(document ? 'soft' : 'outline'),
            'w-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue',
          )}
        >
          {t(busy ? 'uploading' : document ? 'replace' : 'upload')}
        </label>
      </div>
      <Failure error={error} overrides={{ FILE_INVALID: t('fileInvalid') }} />
    </li>
  );
}
