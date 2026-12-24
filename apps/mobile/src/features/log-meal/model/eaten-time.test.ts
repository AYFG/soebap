import { expect, test } from 'vitest';

import { formatTimeInput, parseEatenAt, timeText } from './eaten-time';

const now = new Date(2030, 0, 10, 12, 0).getTime();

test('숫자만 적어도 시각이 된다', () => {
  expect(['8', '08', '830', '0830', '08:305', '08:3'].map(formatTimeInput)).toEqual(['8', '08', '8:30', '08:30', '08:30', '0:83']);
  expect([timeText(new Date(2030, 0, 10, 8, 5).getTime()), timeText(null)]).toEqual(['08:05', '']);
});

test('먹은 시각은 그날의 시각이고, 비우면 모르는 것이다', () => {
  expect(parseEatenAt('2030-01-09', '8:30', now)).toEqual({ eatenAt: new Date(2030, 0, 9, 8, 30).getTime() });
  expect(parseEatenAt('2030-01-10', '', now)).toEqual({ eatenAt: null });
});

test('시각이 아니거나 아직 오지 않았으면 저장하지 않는다', () => {
  for (const text of ['8', '24:00', '8:60', '0:83']) expect(parseEatenAt('2030-01-09', text, now)).toHaveProperty('error');
  expect(parseEatenAt('2030-01-10', '12:01', now)).toHaveProperty('error');
  expect(parseEatenAt('2030-01-09', '23:00', now)).not.toHaveProperty('error');
});
