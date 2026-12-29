import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { bestOneRepMax, estimatedOneRepMax, setVolume, totalVolume, type CalcSet } from './calc';

type Case<I, O> = { name: string; input: I; expected: O };
type Fixture<K extends string> = { tolerance: number; sets: Case<CalcSet, number | null>[] } & Record<
  K,
  Case<CalcSet[], number | null>[]
>;

// 서버와 함께 쓰는 저장소 루트의 fixtures/
const load = <T>(name: string): T =>
  JSON.parse(readFileSync(new URL(`../../../../../../fixtures/${name}`, import.meta.url), 'utf8'));

function check(actual: number | null, expected: number | null, tolerance: number) {
  if (expected === null || actual === null) expect(actual).toBe(expected);
  else expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
}

describe('S1 S2 추정 1RM', () => {
  const f = load<Fixture<'days'>>('estimated-one-rep-max.json');
  test.each(f.sets)('$name', (c) => check(estimatedOneRepMax(c.input), c.expected, f.tolerance));
  test.each(f.days)('S3 그날: $name', (c) => check(bestOneRepMax(c.input), c.expected, f.tolerance));
});

describe('S1 S12 볼륨', () => {
  const f = load<Fixture<'totals'>>('volume.json');
  test.each(f.sets)('$name', (c) => check(setVolume(c.input), c.expected, f.tolerance));
  test.each(f.totals)('합계: $name', (c) => check(totalVolume(c.input), c.expected, f.tolerance));
});
