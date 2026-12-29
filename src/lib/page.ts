import 'server-only';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { cache } from 'react';
import { services } from '@/server/app';

/** `export const generateMetadata = titled('news.title')` names a page in the browser tab. */
export const titled = (key: string) => async (): Promise<Metadata> => ({
  title: (await getTranslations())(key),
});

/** Name, club and role of the person who is logged in. Asked once for each request. */
export const personOf = cache((userId: string) => services().auth.me(userId));

/** One value from the address, never a list. */
export const one = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : undefined;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** An id from the address. Anything else counts as absent. */
export const idOf = (value: string | string[] | undefined) => {
  const text = one(value);
  return text && UUID.test(text) ? text : undefined;
};
