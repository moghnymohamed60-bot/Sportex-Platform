'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useId } from 'react';
import { ActionButton } from '@/components/ui/action';
import { buttonClass } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { useToast } from '@/components/ui/toast';
import { api, ApiError, sendFile } from '@/lib/api';
import { cx } from '@/lib/cx';
import { useAction } from '@/lib/use-action';
import { maxPhotoBytes, photoTypes, type UploadTarget } from '@/shared';

export function PhotoForm({ has }: { has: boolean }) {
  const t = useTranslations();
  const id = useId();
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error } = useAction();
  const send = async (file: File) => {
    const done = await run(async () => {
      if (!photoTypes.includes(file.type as never) || file.size > maxPhotoBytes) {
        throw new ApiError('FILE_INVALID', 'Not a photo that can be used.');
      }
      const target = await api<UploadTarget>('POST', 'members/me/photo-upload', {
        body: { contentType: file.type },
      });
      await sendFile(target, file);
      await api('PUT', 'members/me/photo', { body: { key: target.key } });
    });
    if (!done) return;
    toast(t('photo.saved'));
    router.refresh();
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <input
          id={id}
          type="file"
          accept={photoTypes.join(',')}
          disabled={busy}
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
            buttonClass('primary'),
            'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue',
          )}
        >
          {t(busy ? 'switch.uploading' : has ? 'photo.change' : 'photo.choose')}
        </label>
        {has && (
          <ActionButton
            method="DELETE"
            path="members/me/photo"
            variant="danger-outline"
            done={t('photo.removed')}
            confirm={{
              title: t('photo.removeAsk'),
              text: t('photo.removeText'),
              yes: t('photo.remove'),
              no: t('common.cancel'),
            }}
          >
            {t('photo.remove')}
          </ActionButton>
        )}
      </div>
      <Failure error={error} />
    </div>
  );
}
