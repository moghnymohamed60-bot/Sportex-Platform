import { getTranslations } from 'next-intl/server';
import { NewsForm } from '@/components/admin/news-form';
import { Pager } from '@/components/admin/pager';
import { ActionButton } from '@/components/ui/action';
import { Card, Chip, Empty, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('staff.news.title');

export default async function AdminNewsPage({ searchParams }: PageProps<'/admin/news'>) {
  const actor = await requireRole('ADMIN');
  const cursor = idOf((await searchParams).cursor);
  const { news, overview } = services();
  const [all, t, { items, next }, { now }] = await Promise.all([
    getTranslations(),
    getTranslations('staff.news'),
    news.announcements(actor, { cursor, limit: 10 }),
    overview.overview(actor),
  ]);
  return (
    <>
      <PageHead
        trail={[{ label: all('staff.admin.trail'), href: '/admin' }]}
        title={t('title')}
        subtitle={t('subtitle')}
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <NewsForm today={f.clubDay(now)} />
        <Card title={t('published')}>
          {items.length ? (
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li key={item.id} className="flex items-start gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-0 grow">
                    {item.tag && <Chip>{item.tag}</Chip>}
                    <p className="mt-1 font-bold">{item.title}</p>
                    <p className="line-clamp-2 text-sm text-steel">{item.body}</p>
                    <p className="mt-1 text-xs text-steel">
                      {f.dots(
                        f.moment(item.publishedAt),
                        item.eventAt && `${t('eventDay')}: ${f.moment(item.eventAt)}`,
                      )}
                    </p>
                  </div>
                  <ActionButton
                    method="DELETE"
                    path={`admin/announcements/${item.id}`}
                    variant="danger-outline"
                    done={t('removed')}
                    aria-label={t('removeOne', { title: item.title })}
                    confirm={{
                      title: t('removeOne', { title: item.title }),
                      text: t('removeText'),
                      yes: t('remove'),
                      no: all('common.cancel'),
                    }}
                  >
                    {t('remove')}
                  </ActionButton>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="news" title={t('none')} />
          )}
          <Pager base="/admin/news?" next={next} cursor={cursor} />
        </Card>
      </div>
    </>
  );
}
