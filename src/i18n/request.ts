import { getRequestConfig } from 'next-intl/server';
import messages from './en.json';

// English only for now. Arabic adds a second file and dir="rtl" in the root layout.
export default getRequestConfig(() => ({ locale: 'en', timeZone: 'Africa/Cairo', messages }));
