import { expect, test } from 'vitest';

import { formatBytes, formatClock, formatVolume, formatWeight, move, nearbyValues, routineLetter, uuidv7 } from './index';

test('UUIDv7 형식이고 만든 순서대로 정렬된다', () => {
  const now = Date.UTC(2030, 0, 1);
  const ids = Array.from({ length: 5000 }, () => uuidv7(now));
  expect(ids[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(parseInt(ids[0]!.replace(/-/g, '').slice(0, 12), 16)).toBe(now);
  expect([...ids].sort()).toEqual(ids);
  expect(new Set(ids).size).toBe(ids.length);
});

test('시각과 무게를 문서의 모양으로 쓴다', () => {
  expect([formatClock(0), formatClock(90), formatClock(3725)]).toEqual(['0:00', '1:30', '1:02:05']);
  expect([formatWeight(62.5), formatWeight(60), formatWeight(10, true), formatWeight(-20, true), formatWeight(0, true)]).toEqual(
    ['62.5', '60', '+10', '−20', '0'],
  );
  expect([formatVolume(999.6), formatVolume(1234567)]).toEqual(['1,000', '1,234,567']);
  expect([0, 2, 26].map(routineLetter)).toEqual(['A', 'C', 'AA']);
  expect(move(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
});

test('가까운 값은 늘 8개다', () => {
  expect(nearbyValues(60, 2.5, 0)).toEqual([50, 52.5, 55, 57.5, 62.5, 65, 67.5, 70]);
  expect(nearbyValues(2, 1, 1)).toEqual([1, 3, 4, 5, 6, 7, 8, 9]);
  expect(nearbyValues(2029, 1, 1900, 2030)).toEqual([2025, 2026, 2027, 2028, 2030]);
  expect(nearbyValues(0, 2.5, -Infinity)).toEqual([-10, -7.5, -5, -2.5, 2.5, 5, 7.5, 10]);
});

test('용량은 읽기 쉬운 단위로 적는다', () => {
  expect([0, 33_400, 36_175_872, 2_254_857_830].map(formatBytes)).toEqual(['0KB', '33KB', '34.5MB', '2.1GB']);
});
