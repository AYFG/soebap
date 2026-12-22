import { expect, test } from 'vitest';

import { makeScale, nearestPoint } from './scale';

test('처음 날은 왼쪽, 마지막 날은 오른쪽, 큰 값은 위', () => {
  const s = makeScale([10, 20], '2030-01-01', '2030-01-11', 100, 50);
  expect([s.x('2030-01-01'), s.x('2030-01-06'), s.x('2030-01-11')]).toEqual([0, 50, 100]);
  expect([s.y(20), s.y(10)]).toEqual([0, 50]);
  expect(makeScale([7, 7], '2030-01-01', '2030-01-01', 100, 50).y(7)).toBe(25);
});

test('누른 자리에서 가장 가까운 날을 고른다', () => {
  const s = makeScale([1], '2030-01-01', '2030-01-11', 100, 50);
  const points = [{ date: '2030-01-01', value: 1 }, { date: '2030-01-05', value: 2 }];
  expect(nearestPoint(points, 25, s)?.value).toBe(2);
  expect(nearestPoint(points, -5, s)?.value).toBe(1);
  expect(nearestPoint([], 0, s)).toBeNull();
});
