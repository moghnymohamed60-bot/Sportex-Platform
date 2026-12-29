import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Photo } from '@/components/photo';
import { PageHead } from '@/components/ui/parts';
import { images } from '@/lib/images';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('credits'))('title') };
}

/** Every photographer and licence. Linked from the footer and Settings. */
export default async function CreditsPage() {
  const t = await getTranslations();
  return (
    <>
      <PageHead title={t('credits.title')} subtitle={t('credits.intro')} />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((image, index) => (
          <li key={image.id} className="flex gap-4 rounded-card bg-white p-3 shadow-card">
            <Photo
              id={image.id}
              sizes="96px"
              decorative
              loading={index < 12 ? 'eager' : 'lazy'}
              className="size-24 shrink-0 rounded-xl"
            />
            <div className="min-w-0 text-sm">
              <p className="font-semibold">
                {image.altText ? t(`photos.${image.id}`) : image.subject}
              </p>
              {image.source === 'client-supplied' ? (
                <p className="text-steel">{t('credits.own')}</p>
              ) : (
                <p className="mt-1 text-steel">
                  <a className="text-ink underline" href={image.sourcePageUrl}>
                    {t('credits.by', { name: image.photographer })}
                  </a>
                  <br />
                  <a className="text-ink underline" href={image.licenceUrl}>
                    {image.licence}
                  </a>
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
