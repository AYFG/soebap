import { expect, test } from 'vitest';

import { addMonths, monthWeeks } from './month';

test('달을 옮기면 해도 넘어간다', () => {
  expect([addMonths('2030-12', 1), addMonths('2030-01', -1)]).toEqual(['2031-01', '2029-12']);
});

test('일요일부터 시작하고 그 달의 날만 채운다', () => {
  const weeks = monthWeeks('2030-01'); // 1일은 화요일
  expect(weeks[0]).toEqual([null, null, '2030-01-01', '2030-01-02', '2030-01-03', '2030-01-04', '2030-01-05']);
  expect(weeks.flat().filter(Boolean)).toHaveLength(31);
  expect(weeks.every((w) => w.length === 7)).toBe(true);
  expect(monthWeeks('2032-02').flat().filter(Boolean)).toHaveLength(29);
});
