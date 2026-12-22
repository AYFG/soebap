import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
  ...fsd.configs.recommended,
  { ignores: ['**/*.test.ts', '**/migrations/**'] },
  // 한 곳에서만 쓰는 동작도 처음부터 features 로 나눈다(ADR 0005).
  { rules: { 'fsd/insignificant-slice': 'off', 'fsd/excessive-slicing': 'off' } },
]);
