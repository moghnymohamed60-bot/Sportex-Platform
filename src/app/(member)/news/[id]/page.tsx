import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { cache } from 'react';
import { Photo } from '@/components/photo';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Facts, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

const load = cache(async (id: string) => {
  const actor = await requireRole('MEMBER');
  return orNotFound(services().news.announcement(actor, id));
});

export async function generateMetadata({ params }: PageProps<'/news/[id]'>): Promise<Metadata> {
  return { title: (await load((await params).id)).title };
}

export default async function StoryPage({ params }: PageProps<'/news/[id]'>) {
  const story = await load((await params).id);
  const t = await getTranslations();
  return (
    <>
      <PageHead
        trail={[
          { label: t('shell.home'), href: '/home' },
          { label: t('news.title'), href: '/news' },
        ]}
        title={story.title}
        here={t('news.one')}
        subtitle={f.dots(t('news.author'), f.date(story.publishedAt))}
      >
        <ButtonLink href="/news" variant="outline">
          ‹ {t('news.back')}
        </ButtonLink>
      </PageHead>
      <article className="overflow-hidden rounded-card border border-border bg-white shadow-card">
        {story.imageId && (
          <Photo
            id={story.imageId}
            loading="eager"
            sizes="(min-width: 1148px) 1100px, 100vw"
            className="aspect-video w-full sm:aspect-21/9"
          />
        )}
        <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[1fr_300px]">
          <div>
            {story.tag && <Chip>{story.tag}</Chip>}
            <p className="mt-3 max-w-prose leading-relaxed whitespace-pre-line">{story.body}</p>
          </div>
          {story.eventAt && (
            <Card className="self-start">
              <Facts
                items={[
                  [t('news.when'), f.moment(story.eventAt)],
                  [t('news.where'), story.eventPlace],
                ]}
              />
            </Card>
          )}
        </div>
      </article>
    </>
  );
}
