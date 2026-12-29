import { getRequestConfig } from 'next-intl/server';
import { images } from '@/lib/images';
import messages from './en.json';

/** The English alt texts live in the photo manifest, under the keys photos.<id>. */
const photos = Object.fromEntries(images.filter((i) => i.altText).map((i) => [i.id, i.altText]));

// English only for now. Arabic adds a second file and dir="rtl" in the root layout.
export default getRequestConfig(() => ({
  locale: 'en',
  timeZone: 'Africa/Cairo',
  messages: { ...messages, photos },
}));
