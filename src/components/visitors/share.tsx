'use client';
import { useTranslations } from 'next-intl';
import { Button, buttonClass } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';

/** The link to the pass, and the usual ways to send it. */
export function ShareLink({ url, message }: { url: string; message: string }) {
  const t = useTranslations('pass');
  const toast = useToast();
  const text = encodeURIComponent(message);
  const ways = [
    ['whatsapp', `https://wa.me/?text=${text}`],
    ['email', `mailto:?subject=${encodeURIComponent(t('title'))}&body=${text}`],
    ['messages', `sms:?&body=${text}`],
  ] as const;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          label={t('link')}
          readOnly
          dir="ltr"
          value={url}
          className="min-w-0 grow basis-60"
          onFocus={(event) => event.target.select()}
        />
        <Button
          size="lg"
          onClick={() =>
            navigator.clipboard.writeText(url).then(
              () => toast(t('copied')),
              () => toast(t('failed')),
            )
          }
        >
          {t('copy')}
        </Button>
      </div>
      <ul className="flex flex-wrap gap-3">
        {ways.map(([way, href]) => (
          <li key={way}>
            <a href={href} target="_blank" rel="noreferrer" className={buttonClass('outline')}>
              {t(way)}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
