'use client';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icon-names';
import { api } from '@/lib/api';
import { cx } from '@/lib/cx';
import type { AppNotification } from '@/shared';

const icons: Record<AppNotification['type'], IconName> = {
  RECOVERY_PLAN: 'pulse',
  TRAINING: 'calendar',
  MATCH: 'trophy',
  ANNOUNCEMENT: 'news',
  PAYMENT: 'card',
  BOOKING: 'court',
  FAMILY: 'users',
  REGISTRATION: 'clipboard',
  VISITOR: 'qr',
  MEMBERSHIP: 'card',
  TRIP: 'bus',
  MEDICAL: 'heart',
  COACH_COMMENT: 'chat',
};

/** Opening a notification also marks it as read. */
export function NoticeList({ items }: { items: (AppNotification & { when: string })[] }) {
  const t = useTranslations('notifications');
  const router = useRouter();
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-white shadow-card">
      {items.map((item) => {
        const read = () => {
          if (item.read) return;
          // Not being able to mark it must not stop the page from opening.
          api('POST', `notifications/${item.id}/read`).then(
            () => router.refresh(),
            () => undefined,
          );
        };
        const look = cx(
          'flex w-full items-start gap-4 p-4 text-start hover:bg-bg sm:px-6',
          !item.read && 'bg-tint/50',
        );
        const body = (
          <>
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-tint text-ink">
              <Icon name={icons[item.type]} />
            </span>
            <span className="min-w-0 grow">
              <span className={cx('block', item.read ? 'font-semibold' : 'font-bold')}>
                {item.title}
              </span>
              <span className="block text-sm text-slate">{item.body}</span>
              <span className="block pt-0.5 text-xs text-slate">{item.when}</span>
            </span>
            {!item.read && (
              <span className="mt-2 size-2.5 shrink-0 rounded-full bg-blue">
                <span className="sr-only">{t('unreadDot')}</span>
              </span>
            )}
          </>
        );
        return (
          <li key={item.id}>
            {item.deepLink ? (
              <Link href={item.deepLink} onClick={read} className={look}>
                {body}
              </Link>
            ) : (
              <button type="button" onClick={read} disabled={item.read} className={look}>
                {body}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
