import type { useTranslations } from 'next-intl';

const rules = new Intl.PluralRules('en', { type: 'ordinal' });
/** "3rd" */
export const ordinal = (t: ReturnType<typeof useTranslations<never>>, value: number) =>
  t(`ordinal.${rules.select(value)}`, { value });
export const signed = (value: number) =>
  value > 0 ? `+${value}` : String(value).replace('-', '−');
export const outcome = ({ scoreFor, scoreAgainst }: { scoreFor: number; scoreAgainst: number }) =>
  scoreFor > scoreAgainst ? 'won' : scoreFor < scoreAgainst ? 'lost' : 'drawn';
