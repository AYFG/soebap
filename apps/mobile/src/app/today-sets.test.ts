import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { listExercises, seedExercises } from '@/entities/exercise';
import { currentExercise, getActiveWorkout } from '@/entities/workout';
import { getExerciseHistory, updateSet } from '@/entities/workout-set';
import { completeSet, undoSet } from '@/features/complete-set';
import { doneSetLabels } from '@/features/edit-set/model/format';
import { dropDrafts, setKey, useSetDraft } from '@/features/edit-set/model/draft';
import { removeDoneSet } from '@/features/edit-past-workout';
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
/** 다음 세트에 미리 채운 값 */
const plan = () =>
  planSet(active(), current(), getExerciseHistory(current().exerciseId, active().session.id), useSetDraft.getState().drafts);
/** 휴식 화면의 세트 줄 */
const rest = () => describeProgress(current(), planSet(active(), current(), getExerciseHistory(current().exerciseId, active().session.id)));
/** 순서 화면의 남은 종목 줄 */
const goals = () => active().exercises.map((e) => describeGoal(e));

beforeAll(migrateDatabase);
beforeEach(() => {
  now = T0;
  useSetDraft.setState({ drafts: {}, openKey: null, picking: null });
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

test('S17 하던 종목의 세트를 고치면 앞 세트와 다음 세트에 바로 반영되고 휴식은 그대로다', () => {
  lift(60, 10, 8);
  const { restEndsAt, restSetId } = active().state;
  updateSet(current().sets[0]!.id, { weightKg: 65, reps: 7, rpe: 9 });
  expect(rest()).toBe('2 / 3 세트 · 앞 세트 65×7 @9');
  expect(goals()[0]).toBe('1 / 3세트 · 8–12회 · 65×7 @9');
  expect(describeGoal(current(), true)).toBe('1 / 3세트 · 8–12회');
  expect(plan()).toMatchObject({ index: 1, weightKg: 65, reps: 7 });
  expect(active().state).toMatchObject({ restEndsAt, restSetId });
});

test('S17 하던 종목의 세트를 지우면 목표는 그대로 두고 그만큼 다시 하며, 되돌릴 수 있다', () => {
  lift(60, 10, 8);
  lift(62.5, 8, 9);
  const item = current();
  const undo = removeDoneSet(item, item.sets[1]!);
  expect(current()).toMatchObject({ id: item.id, status: 'ACTIVE', targetSets: 3 });
  expect(rest()).toBe('2 / 3 세트 · 앞 세트 60×10 @8');
  expect(plan()).toMatchObject({ index: 1, weightKg: 60, reps: 10 });
  undo();
  expect(rest()).toBe('3 / 3 세트 · 앞 세트 60×10 @8 · 62.5×8 @9');

  for (const set of current().sets) removeDoneSet(item, set);
  expect(current()).toMatchObject({ id: item.id, status: 'ACTIVE', targetSets: 3, sets: [] });
  expect(goals()[0]).toBe('3세트 · 8–12회');
});

test('S17 본 세트 전에 워밍업을 지워도 종목을 건너뛰지 않는다', () => {
  lift(40, 10, null, true);
  const item = current();
  removeDoneSet(item, item.warmups[0]!);
  expect(current()).toMatchObject({ id: item.id, status: 'ACTIVE', warmups: [] });
  expect(rest()).toBe('1 / 3 세트');
});

test('S17 뒤로 미룬 종목의 세트를 지워도 하던 종목은 그대로다', () => {
  lift(60, 10, 8);
  const [bench, squat] = active().exercises;
  reorderExercises(active().session.id, [squat!.id, bench!.id]);
  removeDoneSet(bench!, bench!.sets[0]!);
  expect(current().id).toBe(squat!.id);
  expect(goals()).toEqual(['3세트 · 8–12회', '3세트 · 8–12회']);
});

test('S17 지워서 차례가 당겨져도 전에 그 차례에 적었던 값이 되살아나지 않는다', () => {
  lift(60, 10, 8);
  const item = current();
  useSetDraft.getState().set(setKey(item.id, false, 1), { weightKg: 80, reps: 3 });
  useSetDraft.getState().set(setKey(item.id, true, 0), { weightKg: 30 });
  lift(80, 3, 9);
  const second = current().sets[1]!;
  dropDrafts(second);
  removeDoneSet(item, second);
  expect(plan()).toMatchObject({ index: 1, weightKg: 60, reps: 10 });
  expect(useSetDraft.getState().drafts).toEqual({ [setKey(item.id, true, 0)]: { weightKg: 30 } });
});
