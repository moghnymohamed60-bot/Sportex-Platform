'use client';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button, ButtonLink } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { Select, TextField } from '@/components/ui/field';
import { Facts, Success } from '@/components/ui/parts';
import { api } from '@/lib/api';
import { schemaResolver } from '@/lib/form';
import { date } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { emailSchema, type MembershipInput, membershipSchema, type SignupMember } from '@/shared';
import { CodeForm } from './code-form';
import { NewPassword } from './new-password';
import { useNewPassword } from './use-new-password';

/** Two steps: prove the membership, then choose an email and password and confirm the email. */
export function SignUp({ clubs }: { clubs: { id: string; name: string }[] }) {
  const t = useTranslations();
  const { run, busy, error, setError } = useAction();
  const [member, setMember] = useState<SignupMember | null>(null);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [account, setAccount] = useState<{ signupId: string; password: string } | null>(null);
  const [done, setDone] = useState(false);

  const only = clubs.length === 1 ? clubs[0]?.id : undefined;
  const step1 = useForm<MembershipInput, unknown, MembershipInput>({
    defaultValues: { clubId: only ?? '', membershipNo: '', birthDate: '' },
    resolver: schemaResolver(membershipSchema, (field) =>
      t(
        field === 'clubId'
          ? 'signup.clubRequired'
          : field === 'birthDate'
            ? 'signup.dateRequired'
            : 'signup.memberIdRequired',
      ),
    ),
  });
  const passwords = useNewPassword();
  const { errors } = step1.formState;

  if (done) {
    return (
      <Success
        title={t('signup.doneTitle')}
        text={t('signup.doneBody')}
        actions={
          <ButtonLink href="/login" size="cta" className="w-full">
            {t('signup.toLogin')}
          </ButtonLink>
        }
      />
    );
  }

  const start = () =>
    api<{ signupId: string }>('POST', 'signup/start', {
      body: { ...step1.getValues(), email: email.trim() },
    });

  if (account) {
    return (
      <CodeForm
        title={t('code.title')}
        text={t('code.body', { email })}
        submit={t('signup.confirm')}
        onCode={async (code) => {
          await api('POST', 'signup/complete', { body: { ...account, code } });
          setDone(true);
        }}
        onResend={async () => {
          const { signupId } = await start();
          setAccount({ ...account, signupId });
        }}
        back={{ label: t('common.back'), onClick: () => setAccount(null) }}
      />
    );
  }

  if (member) {
    return (
      <form
        method="post"
        noValidate
        className="space-y-5"
        onSubmit={(event) => {
          const valid = emailSchema.safeParse(email).success;
          setEmailError(valid ? undefined : t('fields.emailInvalid'));
          void passwords.handleSubmit(async ({ password }) => {
            if (!valid) return;
            const result = await run(start);
            if (result) setAccount({ signupId: result.data.signupId, password });
          })(event);
        }}
      >
        <div className="text-center">
          <h1 className="text-[28px] leading-tight font-bold">{t('signup.detailsTitle')}</h1>
          <p className="mt-2 text-sm font-semibold text-ink">{t('signup.step2')}</p>
        </div>
        <div className="rounded-xl border border-blue bg-tint p-5 [&_dt]:text-xs">
          <Facts
            columns={2}
            items={[
              [t('signup.fullName'), member.fullName],
              [t('fields.memberId'), member.membershipNo],
              [t('signup.birthDate'), date(member.birthDate)],
              [t('signup.age'), member.age],
              [t('signup.memberType'), t(`memberType.${member.type}`)],
            ]}
          />
        </div>
        <TextField
          label={t('fields.email')}
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          placeholder={t('login.email')}
          hint={t('login.subtitle')}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={emailError}
        />
        <NewPassword form={passwords} />
        <Failure error={error} />
        <Button type="submit" size="cta" className="w-full" busy={busy}>
          {t('signup.create')}
        </Button>
        <p className="text-center">
          <Button
            variant="quiet"
            onClick={() => {
              setError(null);
              setMember(null);
            }}
          >
            {t('entry.backToStep1')}
          </Button>
        </p>
      </form>
    );
  }

  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={step1.handleSubmit(async (body) => {
        const result = await run(() => api<SignupMember>('POST', 'signup/verify', { body }));
        if (result) setMember(result.data);
      })}
    >
      <div className="text-center">
        <h1 className="text-[28px] leading-tight font-bold">{t('signup.title')}</h1>
        <p className="mt-2 text-sm text-steel">{t('signup.step1')}</p>
      </div>
      {!only && (
        <Select
          label={t('fields.club')}
          error={errors.clubId?.message}
          {...step1.register('clubId')}
        >
          <option value="">{t('signup.clubPlaceholder')}</option>
          {clubs.map((club) => (
            <option key={club.id} value={club.id}>
              {club.name}
            </option>
          ))}
        </Select>
      )}
      <TextField
        label={t('fields.memberId')}
        placeholder={t('signup.memberIdPlaceholder')}
        inputMode="numeric"
        error={errors.membershipNo?.message}
        {...step1.register('membershipNo')}
      />
      <TextField
        label={t('signup.birthDate')}
        type="date"
        autoComplete="bday"
        error={errors.birthDate?.message}
        {...step1.register('birthDate')}
      />
      <Failure error={error} />
      <Button type="submit" size="cta" className="w-full" busy={busy}>
        {t('signup.verify')}
      </Button>
      <p className="text-center">
        <Link
          href="/login"
          className="inline-block py-2 text-sm font-semibold text-ink hover:underline"
        >
          {t('signup.haveAccount')}
        </Link>
      </p>
    </form>
  );
}
