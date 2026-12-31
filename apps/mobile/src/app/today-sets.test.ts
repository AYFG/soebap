import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { listExercises, seedExercises } from '@/entities/exercise';
import { currentExercise, getActiveWorkout } from '@/entities/workout';
import { getExerciseHistory } from '@/entities/workout-set';
import { completeSet, undoSet } from '@/features/complete-set';
import { doneSetLabels } from '@/features/edit-set/model/format';
import { finishWorkout } from '@/features/finish-workout';
import { reorderExercises } from '@/features/reorder-exercises';
import { startFreeWorkout } from '@/features/start-workout';
import { db, migrateDatabase, schema } from '@/shared/db';
import { describeProgress, planSet } from '@/widgets/exercise-card/model/plan-set';
import { describeGoal } from '@/widgets/exercise-order/model/describe-goal';

// 화면 부품은 Node 에서 불러올 수 없으므로 값만 쓴다.
vi.mock('@/features/edit-set', async () => ({
  ...(await import('@/features/edit-set/model/draft')),
  ...(await import('@/features/edit-set/model/format')),
}));

const T0 = new Date(2030, 0, 1, 19).getTime();
const MIN = 60_000;
let now = T0;

const idOf = (name: string) => listExercises().find((e) => e.name === name)!.id;
const active = () => getActiveWorkout()!;
const current = () => currentExercise(active().exercises)!;
const lift = (weightKg: number, reps: number, rpe: number | null, isWarmup = false) =>
  completeSet({ sessionExerciseId: current().id, weightKg, reps, rpe, isWarmup }, (now += MIN));
/** 휴식 화면의 세트 줄 */
const rest = () => describeProgress(current(), planSet(active(), current(), getExerciseHistory(current().exerciseId, active().session.id)));
/** 순서 화면의 남은 종목 줄 */
const goals = () => active().exercises.map(describeGoal);

beforeAll(migrateDatabase);
beforeEach(() => {
  now = T0;
  const s = schema;
  for (const t of [s.localWorkoutState, s.workoutSet, s.workoutSessionExercise, s.workoutSession, s.workoutExercise]) db.delete(t).run();
  seedExercises();
  startFreeWorkout([idOf('벤치프레스'), idOf('스쿼트')], T0);
});

test('S16 끝낸 세트가 없으면 아무것도 붙이지 않는다', () => {
  expect(doneSetLabels(current())).toEqual([]);
  expect(rest()).toBe('1 / 3 세트');
  expect(goals()).toEqual(['3세트 · 8–12회', '3세트 · 8–12회']);
});

test('S16 하는 종목에만 오늘 끝낸 세트를 한 순서대로 붙이고, 되돌리면 뺀다', () => {
  lift(67.5, 9, 8);
  lift(67.5, 8, null);
  expect(doneSetLabels(current())).toEqual(['67.5×9 @8', '67.5×8']);
  expect(rest()).toBe('3 / 3 세트 · 앞 세트 67.5×9 @8 · 67.5×8');
  expect(goals()).toEqual(['2 / 3세트 · 8–12회 · 67.5×9 @8 · 67.5×8', '3세트 · 8–12회']);
  undoSet(now);
  expect(rest()).toBe('2 / 3 세트 · 앞 세트 67.5×9 @8');
});

test('S16 워밍업도 끝낸 종목의 줄처럼 앞에 붙이고, 세트 수에는 넣지 않는다', () => {
  lift(40, 10, null, true);
  expect(rest()).toBe('1 / 3 세트 · 앞 세트 워밍업 40×10');
  expect(goals()[0]).toBe('3세트 · 8–12회 · 워밍업 40×10');
});

test('S16 다음 종목으로 넘어가면 붙이지 않고, 미룬 종목은 끝낸 세트를 그대로 보인다', () => {
  lift(60, 10, 8);
  const [bench, squat] = active().exercises;
  reorderExercises(active().session.id, [squat!.id, bench!.id]);
  expect(current().exercise.name).toBe('스쿼트');
  expect(rest()).toBe('1 / 3 세트');
  expect(goals()).toEqual(['3세트 · 8–12회', '1 / 3세트 · 8–12회 · 60×10 @8']);
});

test('S16 지난번 운동의 세트는 붙이지 않는다', () => {
  lift(60, 10, 8);
  finishWorkout((now += MIN));
  startFreeWorkout([idOf('벤치프레스')], (now += MIN));
  expect(rest()).toBe('1 / 3 세트');
  expect(goals()).toEqual(['3세트 · 8–12회']);
});
