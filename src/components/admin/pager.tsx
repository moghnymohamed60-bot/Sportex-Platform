import { useTranslations } from 'next-intl';
import { ButtonLink } from '@/components/ui/button';

/** The next part of a long list. `base` already holds the other choices. */
export function Pager({
  base,
  next,
  cursor,
}: {
  base: string;
  next: string | null;
  cursor?: string;
}) {
  const t = useTranslations('common');
  if (!next && !cursor) return null;
  return (
    <div className="mt-5 flex flex-wrap justify-center gap-3">
      {cursor && (
        <ButtonLink href={base} variant="outline">
          {t('firstPage')}
        </ButtonLink>
      )}
      {next && (
        <ButtonLink href={`${base}&cursor=${next}`} variant="outline">
          {t('nextPage')}
        </ButtonLink>
      )}
    </div>
  );
}
