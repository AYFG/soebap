import { defineConfig } from 'vitest/config';

import base from './vitest.config';

// 진짜 서버가 있어야 하는 시험. test/live/run.mjs 가 서버를 띄우고 부른다.
export default defineConfig({ ...base, test: { ...base.test, include: ['test/live/*.test.ts'], testTimeout: 30_000 } });
