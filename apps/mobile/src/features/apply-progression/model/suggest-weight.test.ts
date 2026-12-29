import { describe, expect, test } from 'vitest';

import type { PastWorkout } from '@/entities/workout-set';

import { suggestWeight } from './suggest-weight';

/** 최근 것부터: 하루를 [무게, 횟수들] 로 쓴다. */
const days = (...list: [number, ...number[]][]): PastWorkout[] =>
  list.map(([weightKg, ...reps], i) => ({
    sessionId: String(i),
    date: '2030-01-01',
    bodyWeightAvgKg: null,
    sets: reps.map((r) => ({ weightKg, reps: r })),
    warmups: [],
  }));

const suggest = (weightKg: number, history: PastWorkout[], over: object = {}) =>
  suggestWeight({
    exercise: { equipment: 'BARBELL', bodyPart: 'CHEST', incrementKg: 2.5 },
    minReps: 8,
    maxReps: 12,
    weightKg,
    history,
    bodyWeightAvgKg: null,
    ...over,
  });

describe('같은 무게로 한 지난 결과', () => {
  test('모두 최대 횟수를 채우면 증량 단위만큼 올린다', () => {
    expect(suggest(60, days([60, 12, 12, 12]))).toEqual({ kind: 'RAISE', weightKg: 62.5 });
    expect(suggest(60, days([60, 13, 12, 12]))).toEqual({ kind: 'RAISE', weightKg: 62.5 });
  });
  test('최소와 최대 사이면 제안하지 않는다', () => {
    expect(suggest(60, days([60, 12, 12, 11]))).toBeNull();
  });
  test('최소 횟수를 한 번 못 채우면 유지한다', () => {
    expect(suggest(60, days([60, 8, 8, 7], [60, 9, 8, 8]))).toEqual({ kind: 'KEEP' });
  });
  test('두 번 연속 못 채우면 약 10% 낮추고 증량 단위에 맞춘다', () => {
    expect(suggest(60, days([60, 8, 7, 6], [60, 7, 7, 7], [60, 8, 8, 8]))).toEqual({ kind: 'LOWER', weightKg: 55 });
  });
  test('P1 다른 무게로 한 날이 사이에 있어도 같은 무게끼리 비교한다', () => {
    expect(suggest(60, days([60, 7], [50, 12, 12], [60, 7], [60, 8]))).toEqual({ kind: 'LOWER', weightKg: 55 });
  });
  test('처음 쓰는 무게와 처음 하는 종목은 제안하지 않는다', () => {
    expect(suggest(65, days([60, 12, 12]))).toBeNull();
    expect(suggest(60, [])).toBeNull();
  });
});

test('P2 가볍게 한 날: 더 무거운 무게로 최소 횟수를 채웠으면 올리지 않는다', () => {
  expect(suggest(50, days([50, 12, 12], [60, 8, 8]))).toBeNull();
  expect(suggest(50, days([50, 12, 12], [60, 7, 5]))).toEqual({ kind: 'RAISE', weightKg: 52.5 });
});

test('P3 무겁게 한 날: 해낸 무게에서 한 단계보다 더 무거우면 실패로 보지 않는다', () => {
  expect(suggest(62.5, days([62.5, 6], [62.5, 6], [60, 8]))).toEqual({ kind: 'LOWER', weightKg: 57.5 });
  expect(suggest(65, days([65, 5], [65, 5], [60, 8]))).toBeNull();
  expect(suggest(65, days([65, 5], [60, 8]))).toBeNull();
  expect(suggest(80, days([80, 3], [80, 3]))).toBeNull();
});

test('P4 맨몸은 체중을 더한 무게로 낮추고, 체중을 모르면 유지한다', () => {
  const exercise = { equipment: 'BODYWEIGHT', bodyPart: 'BACK', incrementKg: 2.5 } as const;
  const history = days([10, 6], [10, 6], [10, 8]);
  expect(suggest(10, history, { exercise, bodyWeightAvgKg: 70 })).toEqual({ kind: 'LOWER', weightKg: 2.5 });
  expect(suggest(10, history, { exercise })).toEqual({ kind: 'KEEP' });
});

test('증량 단위가 커서 반올림이 제자리면 한 단계 낮추고, 0 이하로는 내리지 않는다', () => {
  const exercise = { equipment: 'DUMBBELL', bodyPart: 'CHEST', incrementKg: 5 } as const;
  expect(suggest(20, days([20, 6], [20, 6], [20, 8]), { exercise })).toEqual({ kind: 'LOWER', weightKg: 15 });
  expect(suggest(5, days([5, 6], [5, 6], [5, 8]), { exercise })).toEqual({ kind: 'KEEP' });
});
