'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import { Button, type ButtonProps } from './button';
import { Dialog } from './dialog';
import { Failure } from './failure';
import { useToast } from './toast';

interface ActionProps extends Omit<ButtonProps, 'onClick' | 'busy'> {
  method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  /** Said when it worked. */
  done?: string;
  /** Where to go afterwards. Without it the page loads its data again. */
  then?: string;
  /** Asks first. */
  confirm?: { title: string; text?: ReactNode; yes: string; no: string };
  /** Shows the server's own words when something is in the way. */
  said?: boolean;
}

/** One request behind one button. */
export function ActionButton({
  method = 'POST',
  path,
  body,
  done,
  then,
  confirm,
  said,
  children,
  ...props
}: ActionProps) {
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error, setError } = useAction();
  const [asking, setAsking] = useState(false);

  const act = async () => {
    if (!(await run(() => api(method, path, { body })))) return;
    setAsking(false);
    if (done) toast(done);
    if (then) router.push(then);
    router.refresh();
  };
  return (
    <>
      <Button
        {...props}
        busy={busy && !asking}
        onClick={() => {
          setError(null);
          if (confirm) setAsking(true);
          else void act();
        }}
      >
        {children}
      </Button>
      {!asking && Boolean(error) && <Failure error={error} said={said} />}
      {asking && confirm && (
        <Dialog title={confirm.title} onClose={() => setAsking(false)}>
          <div className="space-y-4">
            {confirm.text && <div className="text-sm text-steel">{confirm.text}</div>}
            <Failure error={error} said={said} />
            <div className="flex flex-wrap gap-3">
              <Button
                variant={props.variant?.startsWith('danger') ? 'danger' : 'primary'}
                busy={busy}
                onClick={() => void act()}
              >
                {confirm.yes}
              </Button>
              <Button variant="outline" onClick={() => setAsking(false)}>
                {confirm.no}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** Ends the login. */
export function LogOut({ className, children }: { className?: string; children?: ReactNode }) {
  const t = useTranslations('auth');
  const { run, busy } = useAction();
  return (
    <button
      type="button"
      className={className}
      aria-busy={busy || undefined}
      onClick={async () => {
        // A full page load also empties what the browser kept of the last person's pages.
        if (await run(() => api('POST', 'auth/logout'))) window.location.assign('/login');
      }}
    >
      {children ?? t('logOut')}
    </button>
  );
}
