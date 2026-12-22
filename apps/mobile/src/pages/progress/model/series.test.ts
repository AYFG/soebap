import { expect, test } from 'vitest';

import type { Cardio } from '@/entities/cardio';

import { averageSeries, cardioSeries, changeOf, exerciseSeries } from './series';

const set = (date: string, weightKg: number, reps: number) => ({ exerciseId: 'e', date, weightKg, reps, isWarmup: false });
const run = (date: string, durationSeconds: number, distanceMeters: number | null, speedLevel: number | null = null) =>
  ({ date, durationSeconds, distanceMeters, speedLevel }) as Cardio;

test('체중은 잰 날마다 그날까지의 7일 평균', () => {
  expect(averageSeries([{ date: '2030-01-01', weightKg: 80 }, { date: '2030-01-02', weightKg: 78 }, { date: '2030-01-09', weightKg: 76 }])).toEqual([
    { date: '2030-01-01', value: 80 },
    { date: '2030-01-02', value: 79 },
    { date: '2030-01-09', value: 76 },
  ]);
});

test('종목은 하루의 가장 높은 1RM 과 볼륨 합계', () => {
  const s = exerciseSeries({ equipment: 'BARBELL', bodyPart: 'CHEST' }, [set('2030-01-01', 60, 12), set('2030-01-01', 70, 1), set('2030-01-03', 60, 15)], []);
  expect(s.oneRepMax).toEqual([{ date: '2030-01-01', value: 84 }]);
  expect(s.volume).toEqual([{ date: '2030-01-01', value: 790 }, { date: '2030-01-03', value: 900 }]);
});

test('맨몸 종목은 그날의 체중 평균으로 계산하고, 모르면 비운다', () => {
  const s = exerciseSeries({ equipment: 'BODYWEIGHT', bodyPart: 'BACK' }, [set('2030-01-01', 0, 10), set('2030-02-01', 10, 1)], [{ date: '2030-02-01', weightKg: 80 }]);
  expect(s).toEqual({ oneRepMax: [{ date: '2030-02-01', value: 90 }], volume: [{ date: '2030-02-01', value: 90 }] });
});

test('유산소는 하루를 합쳐 계산한다', () => {
  const s = cardioSeries('TREADMILL', [run('2030-01-01', 1800, 5000), run('2030-01-01', 600, null), run('2030-01-02', 600, 2000), run('2030-01-02', 600, 1000)]);
  expect(s.pace).toEqual([{ date: '2030-01-01', value: 360 }, { date: '2030-01-02', value: 400 }]);
  expect(s.distance.map((p) => p.value)).toEqual([5, 3]);
  expect(cardioSeries('STAIR_CLIMBER', [run('2030-01-01', 900, null, 7), run('2030-01-01', 300, null, 9)])).toMatchObject({
    pace: [], duration: [{ value: 1200 }], speedLevel: [{ value: 9 }],
  });
});

test('12주 전과 견주고, 그때 기록이 없으면 견주지 않는다', () => {
  const points = [{ date: '2030-01-01', value: 80 }, { date: '2030-01-08', value: 82 }, { date: '2030-04-01', value: 90 }];
  expect(changeOf(points, '2030-04-02')).toEqual({ latest: points[2], delta: 8 });
  expect(changeOf(points, '2030-03-01')).toEqual({ latest: points[2], delta: null });
  expect(changeOf([], '2030-04-02')).toBeNull();
});
