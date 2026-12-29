import next from 'eslint-config-next/core-web-vitals';
import typescript from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', 'src/generated/**', 'next-env.d.ts', 'playwright-report/**'] },
  ...next,
  ...typescript,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      // Logging in and out loads a full page, so nothing of the last person stays in the browser.
      '@next/next/no-location-assign-relative-destination': 'off',
      // Used to leave a field out of what a page receives.
      '@typescript-eslint/no-unused-vars': ['warn', { ignoreRestSiblings: true }],
    },
  },
];

export default config;
