import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Photo } from '@/components/photo';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Empty, PageHead } from '@/components/ui/parts';
import { ago } from '@/lib/ago';
import * as f from '@/lib/format';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('news.title');

export default async function NewsPage({ searchParams }: PageProps<'/news'>) {
  const actor = await requireRole('MEMBER');
  const cursor = idOf((await searchParams).after);
  const [t, page] = await Promise.all([
    getTranslations(),
    services().news.announcements(actor, { cursor, limit: 12 }),
  ]);
  return (
    <>
      <PageHead
        trail={[{ label: t('shell.home'), href: '/home' }]}
        title={t('news.title')}
        subtitle={t('news.subtitle')}
      />
      {page.items.length ? (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {page.items.map((item, index) => (
            <li key={item.id}>
              <Link
                href={`/news/${item.id}`}
                className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-white shadow-card hover:border-blue"
              >
                {item.imageId && (
                  <Photo
                    id={item.imageId}
                    decorative
                    loading={index < 3 ? 'eager' : 'lazy'}
                    sizes="(min-width: 1024px) 352px, (min-width: 640px) 50vw, 100vw"
                    className="aspect-video w-full"
                  />
                )}
                <span className="flex grow flex-col items-start gap-2 p-5">
                  {item.tag && <Chip>{item.tag}</Chip>}
                  <span className="text-lg leading-snug font-bold">{item.title}</span>
                  <span className="line-clamp-3 text-sm text-steel">{item.body}</span>
                  <span className="mt-auto pt-2 text-xs text-steel">
                    {item.eventAt
                      ? f.dots(f.moment(item.eventAt), item.eventPlace)
                      : ago(t, page.now, item.publishedAt)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <Empty icon="news" title={t('news.empty')} />
        </Card>
      )}
      {(cursor || page.next) && (
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {cursor && (
            <ButtonLink href="/news" variant="outline">
              {t('news.newest')}
            </ButtonLink>
          )}
          {page.next && (
            <ButtonLink href={`/news?after=${page.next}`} variant="outline">
              {t('news.older')}
            </ButtonLink>
          )}
        </div>
      )}
    </>
  );
}
