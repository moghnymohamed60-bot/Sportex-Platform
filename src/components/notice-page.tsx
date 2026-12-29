import { getTranslations } from 'next-intl/server';
import { NoticeList } from '@/components/notices';
import { ActionButton } from '@/components/ui/action';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, PageHead } from '@/components/ui/parts';
import { ago } from '@/lib/ago';
import { services } from '@/server/app';
import type { Actor } from '@/server/auth/actor';

/** Everything the club told this person. The same page serves members and staff. */
export async function NoticePage({
  actor,
  base,
  home,
  cursor,
}: {
  actor: Actor;
  /** The address of this page. */
  base: string;
  home: { label: string; href: string };
  cursor?: string;
}) {
  const [t, page] = await Promise.all([
    getTranslations(),
    services().news.notifications(actor, { cursor, limit: 20 }),
  ]);
  return (
    <>
      <PageHead
        trail={[home]}
        title={t('notifications.title')}
        subtitle={t('notifications.subtitle', { count: page.unread })}
      >
        {page.unread > 0 && (
          <ActionButton path="notifications/read-all" variant="outline">
            {t('notifications.markAll')}
          </ActionButton>
        )}
      </PageHead>
      {page.items.length ? (
        <NoticeList
          items={page.items.map((item) => ({ ...item, when: ago(t, page.now, item.createdAt) }))}
        />
      ) : (
        <Card>
          <Empty icon="bell" title={t('notifications.empty')} text={t('notifications.emptyText')} />
        </Card>
      )}
      {(cursor || page.next) && (
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {cursor && (
            <ButtonLink href={base} variant="outline">
              {t('notifications.newest')}
            </ButtonLink>
          )}
          {page.next && (
            <ButtonLink href={`${base}?after=${page.next}`} variant="outline">
              {t('notifications.older')}
            </ButtonLink>
          )}
        </div>
      )}
    </>
  );
}
