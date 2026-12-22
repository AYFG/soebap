import { expect, test } from 'vitest';

import { cardioPace, describeCardio, normalizeCardio } from './cardio';

const v = { durationSeconds: 1800, distanceMeters: 5000, speedLevel: 7, incline: 1.5, resistance: 8 };

test('종류마다 정한 값을 계산한다', () => {
  expect(cardioPace('TREADMILL', v)).toBe('6:00 /km');
  expect(cardioPace('OUTDOOR_RUN', { ...v, durationSeconds: 1801 })).toBe('6:00 /km');
  expect(cardioPace('ROWING', v)).toBe('3:00 /500m');
  expect(cardioPace('CYCLE', v)).toBe('시속 10.0km');
  expect(cardioPace('STAIR_CLIMBER', v)).toBeNull();
  expect(cardioPace('TREADMILL', { ...v, distanceMeters: null })).toBeNull();
});

test('그 종류에서 쓰지 않는 값과 0 은 비운다', () => {
  expect(normalizeCardio('STAIR_CLIMBER', v)).toEqual({ ...v, distanceMeters: null, incline: null, resistance: null });
  expect(normalizeCardio('TREADMILL', { ...v, incline: 0 })).toEqual({ ...v, speedLevel: null, incline: null, resistance: null });
});

test('한 줄로 요약한다', () => {
  expect(describeCardio({ kind: 'TREADMILL', ...normalizeCardio('TREADMILL', v) })).toBe('30:00 · 5km · 경사 1.5 · 6:00 /km');
});
