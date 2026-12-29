import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

import { average7d, type DailyWeight } from './average';

const f: {
  tolerance: number;
  cases: { name: string; input: { asOf: string; records: DailyWeight[] }; expected: number | null }[];
} = JSON.parse(readFileSync(new URL('../../../../../../fixtures/body-weight-average.json', import.meta.url), 'utf8'));

test.each(f.cases)('B2 체중 7일 평균: $name', ({ input, expected }) => {
  const actual = average7d(input.records, input.asOf);
  if (expected === null || actual === null) expect(actual).toBe(expected);
  else expect(Math.abs(actual - expected)).toBeLessThanOrEqual(f.tolerance);
});
