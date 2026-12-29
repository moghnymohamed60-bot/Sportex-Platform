import next from 'eslint-config-next/core-web-vitals';
import typescript from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', 'src/generated/**', 'next-env.d.ts', 'playwright-report/**'] },
  ...next,
  ...typescript,
  { rules: { '@typescript-eslint/no-explicit-any': 'error' } },
];

export default config;
