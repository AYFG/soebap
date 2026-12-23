import { expect, test } from 'vitest';

import type { Goal } from '@/entities/goal';

import { completeGoal, DEFAULT_WEEKLY_LOSS, directionOf, draftFrom, suggest, withPace } from './goal-draft';

const goal = (over: Partial<Goal>): Goal => ({
  id: 'g', revision: 1, deleted: false, uploadedRevision: 0, startDate: '2030-01-01',
  kcal: 1800, proteinG: 125, targetWeightKg: 65, weeklyLossKg: 0.5, sex: 'MALE', heightCm: 175, birthYear: 1995, activity: 'NORMAL', ...over,
});

test('저장한 부호대로 방향을 읽는다', () => {
  expect([0.5, 0, -0.25, null].map(directionOf)).toEqual(['LOSS', 'KEEP', 'GAIN', null]);
});

test('방향을 바꾸면 제안이 따라 바뀌고, 음수로 저장한다', () => {
  const draft = { ...draftFrom(goal({}), 70, 2030), targetWeightKg: 75 };
  expect(draft.kcal).toBeNull();
  const kcalOf = (weeklyLossKg: number) => {
    const next = { ...draft, weeklyLossKg };
    return completeGoal(next, suggest(next, 70, 2030))!;
  };
  expect(kcalOf(DEFAULT_WEEKLY_LOSS.GAIN)).toMatchObject({ weeklyLossKg: -0.25, kcal: 2650 });
  expect(kcalOf(DEFAULT_WEEKLY_LOSS.KEEP)).toMatchObject({ weeklyLossKg: 0, kcal: 2350 });
  // 반대 방향이면 유지로 계산한다.
  expect(kcalOf(DEFAULT_WEEKLY_LOSS.LOSS).kcal).toBe(2350);
});

test('직접 조정한 칼로리는 방향을 바꿔도 그대로다', () => {
  const draft = { ...draftFrom(goal({ kcal: 2100 }), 70, 2030), targetWeightKg: 75, weeklyLossKg: -0.25 };
  expect(completeGoal(draft, suggest(draft, 70, 2030))?.kcal).toBe(2100);
});

test('화면에서 고른 속도는 늘리는 목표일 때만 음수로 저장한다', () => {
  const pace = (weeklyLossKg: number) => withPace(draftFrom(goal({ weeklyLossKg }), 70, 2030), 0.3).weeklyLossKg;
  expect([pace(-0.25), pace(0.5)]).toEqual([-0.3, 0.3]);
});
