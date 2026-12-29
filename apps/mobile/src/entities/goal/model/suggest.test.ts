import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

import { isTooFast, suggestKcal, suggestProtein, type KcalInput } from './suggest';

const f: {
  kcal: { name: string; input: KcalInput; expected: number }[];
  proteinG: { name: string; input: { weightKg: number }; expected: number }[];
} = JSON.parse(readFileSync(new URL('../../../../../../fixtures/goal.json', import.meta.url), 'utf8'));

test.each(f.kcal)('B4 하루 칼로리: $name', ({ input, expected }) => {
  expect(suggestKcal(input)).toBe(expected);
});

test.each(f.proteinG)('B3 단백질: $name', ({ input, expected }) => {
  expect(suggestProtein(input.weightKg)).toBe(expected);
});

test('B5 한 주에 체중의 1% 를 넘게 줄이거나 0.5kg 을 넘게 늘릴 때만 알린다', () => {
  expect([isTooFast(0.8, 80, 70), isTooFast(0.9, 80, 70), isTooFast(0.9, 80, 80)]).toEqual([false, true, false]);
  expect([isTooFast(-0.5, 70, 75), isTooFast(-0.6, 70, 75), isTooFast(-0.6, 70, 65)]).toEqual([false, true, false]);
});
