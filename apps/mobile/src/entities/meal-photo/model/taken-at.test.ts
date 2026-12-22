import { expect, test } from 'vitest';

import { parseTakenAt } from './taken-at';

const now = new Date(2030, 1, 1).getTime();

test('찍은 시각은 휴대폰 시각으로 읽는다', () => {
  expect(parseTakenAt({ DateTimeOriginal: '2030:01:28 12:10:05' }, now)).toBe(new Date(2030, 0, 28, 12, 10, 5).getTime());
  expect(parseTakenAt({ DateTime: '2030:01:28 12:10:05' }, now)).toBe(new Date(2030, 0, 28, 12, 10, 5).getTime());
});

test('시각이 없거나 이상하거나 미래면 모르는 것으로 본다', () => {
  for (const exif of [null, {}, { DateTimeOriginal: '0000:00:00 00:00:00' }, { DateTimeOriginal: 'x' }, { DateTimeOriginal: '2030:03:01 00:00:00' }]) {
    expect(parseTakenAt(exif, now)).toBeNull();
  }
});
