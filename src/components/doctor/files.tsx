'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useId } from 'react';
import { ActionButton } from '@/components/ui/action';
import { buttonClass } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { IconTile } from '@/components/ui/parts';
import { useToast } from '@/components/ui/toast';
import { api, ApiError, sendFile } from '@/lib/api';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { useAction } from '@/lib/use-action';
import {
  documentFileTypes,
  type DocumentUpload,
  maxDocumentBytes,
  type MedicalFileView,
} from '@/shared';

/** Takes a click, the keyboard or a file that is dropped on it. */
export function UploadFile({ caseId }: { caseId: string }) {
  const t = useTranslations('doctor.advice');
  const id = useId();
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error } = useAction();
  const send = async (file: File) => {
    const done = await run(async () => {
      if (!documentFileTypes.includes(file.type as never) || file.size > maxDocumentBytes) {
        throw new ApiError('FILE_INVALID', 'Not a file that can be used.');
      }
      const upload = await api<DocumentUpload>('POST', `doctor/cases/${caseId}/files`, {
        body: { fileName: file.name.slice(-150), contentType: file.type },
      });
      await sendFile(upload.target, file);
      await api('POST', `doctor/files/${upload.id}/uploaded`);
    });
    if (!done) return;
    toast(t('uploaded'));
    router.refresh();
  };
  return (
    <div className="space-y-3">
      <div>
        <input
          id={id}
          type="file"
          accept={documentFileTypes.join()}
          disabled={busy}
          className="peer sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void send(file);
          }}
        />
        <label
          htmlFor={id}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const [file] = event.dataTransfer.files;
            if (file) void send(file);
          }}
          className="flex min-h-44 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-lime bg-lime-tint p-5 text-center peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue"
        >
          <span className="font-bold">{t(busy ? 'uploading' : 'drop')}</span>
          <span className="text-xs text-slate">{t('types')}</span>
        </label>
      </div>
      <Failure error={error} />
    </div>
  );
}

export function MedicalFiles({ files }: { files: MedicalFileView[] }) {
  const t = useTranslations('doctor.advice');
  const common = useTranslations('common');
  if (!files.length) return <p className="mt-4 text-sm text-steel">{t('noFiles')}</p>;
  return (
    <ul className="mt-4 divide-y divide-border">
      {files.map((file) => (
        <li key={file.id} className="flex flex-wrap items-center gap-3 py-3">
          <IconTile icon="file" />
          <div className="min-w-32 grow basis-0">
            <p className="font-semibold break-words">{file.fileName}</p>
            <p className="text-xs text-steel">
              {f.dots(
                t('size', { size: Math.max(0.1, file.sizeBytes / 1024 / 1024).toFixed(1) }),
                f.date(file.at),
                file.by,
              )}
            </p>
          </div>
          <a
            href={file.url}
            target="_blank"
            rel="noreferrer"
            aria-label={t('openOne', { name: file.fileName })}
            className={cx(buttonClass('outline'))}
          >
            {t('open')}
          </a>
          <ActionButton
            method="DELETE"
            path={`doctor/files/${file.id}`}
            variant="danger-outline"
            aria-label={t('removeOne', { name: file.fileName })}
            done={t('removed')}
            confirm={{
              title: t('removeTitle'),
              text: t('removeText', { name: file.fileName }),
              yes: t('remove'),
              no: common('back'),
            }}
          >
            {t('remove')}
          </ActionButton>
        </li>
      ))}
    </ul>
  );
}
