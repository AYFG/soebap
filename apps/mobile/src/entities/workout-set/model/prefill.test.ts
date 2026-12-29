import { expect, test } from 'vitest';

import { prefillReps, prefillWarmup, prefillWeight, type PastWorkout } from './prefill';

const barbell = { equipment: 'BARBELL', barWeightKg: 20, incrementKg: 2.5 } as const;
const past = (sets: [number, number][], warmups: [number, number][] = []): PastWorkout => {
  const values = (v: [number, number][]) => v.map(([weightKg, reps]) => ({ weightKg, reps }));
  return { sessionId: 's', date: '2030-01-01', bodyWeightAvgKg: null, sets: values(sets), warmups: values(warmups) };
};

test('무게는 오늘 바꾼 무게, 지난 첫 무게, 시작 무게 순서로 채운다', () => {
  const history = [past([[60, 10], [55, 12]])];
  expect(prefillWeight(barbell, history, [{ weightKg: 65, reps: 8 }])).toBe(65);
  expect(prefillWeight(barbell, history, [])).toBe(60);
  expect(prefillWeight(barbell, [], [])).toBe(20);
  expect(prefillWeight({ ...barbell, equipment: 'BODYWEIGHT' }, [], [])).toBe(0);
});

test('횟수는 그 무게로 한 가장 최근 기록에서 채우고, 없으면 최소 횟수로 채운다', () => {
  const history = [past([[60, 10], [60, 9]]), past([[50, 12], [50, 11]]), past([[60, 5]])];
  expect(prefillReps(history, 60, 0, 8)).toBe(10);
  expect(prefillReps(history, 60, 1, 8)).toBe(9);
  expect(prefillReps(history, 60, 2, 8)).toBe(9);
  expect(prefillReps(history, 50, 1, 8)).toBe(11);
  expect(prefillReps(history, 62.5, 0, 8)).toBe(8);
});

test('S6 두 번째 세트부터는 오늘 그 무게로 방금 한 횟수로 채운다', () => {
  const history = [past([[60, 10], [60, 9]])];
  const today = [{ weightKg: 60, reps: 12 }, { weightKg: 50, reps: 15 }];
  expect(prefillReps(history, 50, 2, 8, today)).toBe(15);
  // 무게를 되돌리면 오늘 그 무게로 한 횟수를 쓴다.
  expect(prefillReps(history, 60, 2, 8, today)).toBe(12);
  // 오늘 하지 않은 무게는 지난 기록에서 찾는다.
  expect(prefillReps(history, 70, 2, 8, today)).toBe(8);
  expect(prefillReps(history, 60, 1, 8, [{ weightKg: 50, reps: 15 }])).toBe(9);
});

test('S11 워밍업은 지난번과 같게, 없으면 본 세트의 절반으로 채운다', () => {
  expect(prefillWarmup(barbell, [past([[60, 10]], [[40, 8]])], 0, 60)).toEqual({ weightKg: 40, reps: 8 });
  expect(prefillWarmup(barbell, [], 0, 65)).toEqual({ weightKg: 32.5, reps: 10 });
  expect(prefillWarmup(barbell, [], 0, 30)).toEqual({ weightKg: 20, reps: 10 });
});
