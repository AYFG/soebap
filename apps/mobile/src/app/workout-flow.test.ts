import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { listExercises, seedExercises, updateExercise } from '@/entities/exercise';
import {
  createRoutine,
  deleteRoutine,
  getNextRoutineId,
  listRoutines,
  reorderRoutineExercises,
  setRoutineExerciseDeleted,
  updateRoutineExercise,
} from '@/entities/routine';
import { canResume, currentExercise, finalSetOwner, getActiveWorkout, getSummary, getWorkout, IDLE_FINISH_MS, listPastSessions, reopenSession } from '@/entities/workout';
import { createCardio, getCardio } from '@/entities/cardio';
import { getExerciseHistory, updateSet } from '@/entities/workout-set';
import { addExercises, resumeWithExercises } from '@/features/add-exercises';
import { addPastFreeWorkout, addPastWorkout } from '@/features/add-past-workout';
import { changeTargetSets, resumeWithSet } from '@/features/adjust-target-sets/model/target-sets';
import { completeSet, undoFinalSet, undoSet } from '@/features/complete-set';
import { deleteWorkout } from '@/features/delete-workout';
import { adjustRestTimer, endRest, restPhase } from '@/features/control-rest-timer';
import { saveCardio } from '@/features/log-cardio/model/log-cardio';
import { finishAbandonedWorkout, finishWorkout } from '@/features/finish-workout';
import { confirmOrder, reorderExercises } from '@/features/reorder-exercises';
import { setExerciseSkipped } from '@/features/skip-exercise';
import { startFreeWorkout, startWorkout } from '@/features/start-workout';
import { swapExercise } from '@/features/swap-exercise';
import { restoreDraft, setKey, useSetDraft } from '@/features/edit-set/model/draft';
import { describeNext, planSet } from '@/widgets/exercise-card/model/plan-set';
import { db, migrateDatabase, schema } from '@/shared/db';

// 화면 부품은 Node 에서 불러올 수 없으므로 값만 쓴다.
vi.mock('@/features/edit-set', () => import('@/features/edit-set/model/draft'));

const T0 = new Date(2030, 0, 1, 19).getTime();
const MIN = 60_000;

const exerciseId = (name: string) => listExercises().find((e) => e.name === name)!.id;

function makeRoutine(...names: string[]) {
  const id = createRoutine(names.map(exerciseId));
  for (const e of listRoutines().find((r) => r.id === id)!.exercises) updateRoutineExercise(e.id, { targetSets: 2 });
  return id;
}

const current = () => currentExercise(getActiveWorkout()!.exercises)!;
const lift = (at: number, over: object = {}) =>
  completeSet({ sessionExerciseId: current().id, weightKg: 60, reps: 10, isWarmup: false, rpe: 8, ...over }, at);

beforeAll(async () => {
  await migrateDatabase();
});

beforeEach(() => {
  for (const t of [
    schema.localWorkoutState,
    schema.workoutCardio,
    schema.workoutSet,
    schema.workoutSessionExercise,
    schema.workoutSession,
    schema.workoutRoutineExercise,
    schema.workoutRoutine,
    schema.workoutExercise,
  ]) {
    db.delete(t).run();
  }
  seedExercises();
});

test('기본 종목은 한 번만 넣는다', () => {
  seedExercises();
  expect(listExercises()).toHaveLength(35);
});

test('R4 루틴 이름은 부위로 짓고, 순서를 바꾸거나 종목을 지우면 다시 짓는다', () => {
  const id = makeRoutine('케이블 푸시다운', '벤치프레스', '오버헤드프레스', '딥스');
  const routine = () => listRoutines().find((r) => r.id === id)!;
  expect(routine().name).toBe('가슴·어깨·삼두');
  const ids = routine().exercises.map((e) => e.id);
  reorderRoutineExercises(id, [...ids].reverse());
  expect(routine().name).toBe('삼두·어깨·가슴');
  setRoutineExerciseDeleted(routine().exercises[0]!, true);
  expect(routine().name).toBe('어깨·가슴');
  for (const e of routine().exercises) setRoutineExerciseDeleted(e, true);
  expect(routine().name).not.toBe('');
});

test('R1 루틴은 순서대로 돌고, 지운 루틴의 다음부터 잇는다', () => {
  const [a, b, c] = [makeRoutine('벤치프레스'), makeRoutine('랫풀다운'), makeRoutine('스쿼트')];
  const run = (id: string, day: number) => {
    startWorkout(id, T0 + day * 24 * 60 * MIN);
    lift(T0 + day * 24 * 60 * MIN + MIN);
    finishWorkout(T0 + day * 24 * 60 * MIN + 2 * MIN);
  };
  expect(getNextRoutineId()).toBe(a);
  run(a, 0);
  expect(getNextRoutineId()).toBe(b);
  run(b, 5);
  const undo = deleteRoutine(b);
  expect(getNextRoutineId()).toBe(c);
  expect(db.select().from(schema.workoutRoutineExercise).all().filter((e) => e.routineId === b && !e.deleted)).toEqual([]);
  undo();
  expect(listRoutines().find((r) => r.id === b)!.exercises).toHaveLength(1);
  deleteRoutine(b);
  run(c, 6);
  expect(getNextRoutineId()).toBe(a);
});

test('R2 자유 운동은 루틴 없이 시작하고, 다음 차례와 루틴 목록을 바꾸지 않는다', () => {
  const [bench, squat] = [exerciseId('벤치프레스'), exerciseId('스쿼트')];
  expect(() => startFreeWorkout([])).toThrow();
  const id = startFreeWorkout([bench, squat], T0);
  expect(startFreeWorkout([squat], T0)).toBe(id);
  expect(getActiveWorkout()).toMatchObject({
    session: { routineId: null },
    exercises: [bench, squat].map((e) => ({ exerciseId: e, targetSets: 3, minReps: 8, maxReps: 12 })),
  });
  lift(T0 + MIN);
  finishWorkout(T0 + 2 * MIN);
  expect([listRoutines(), getNextRoutineId()]).toEqual([[], null]);
  const [a, b] = [makeRoutine('벤치프레스'), makeRoutine('랫풀다운')];
  // 지금까지 자유 운동만 했으면 첫 루틴이다.
  expect(getNextRoutineId()).toBe(a);
  startWorkout(a, T0 + 5 * MIN);
  expect(planSet(getActiveWorkout()!, current(), getExerciseHistory(bench, getActiveWorkout()!.session.id)).weightKg).toBe(60);
  lift(T0 + 6 * MIN);
  finishWorkout(T0 + 7 * MIN);
  startFreeWorkout([squat], T0 + 8 * MIN);
  lift(T0 + 9 * MIN);
  finishAbandonedWorkout(T0 + 9 * MIN + IDLE_FINISH_MS);
  expect([getNextRoutineId(), getActiveWorkout()]).toEqual([b, null]);
  // 세트 없이 끝내면 남지 않는다.
  startFreeWorkout([squat], T0 + 100 * MIN);
  expect(finishWorkout(T0 + 101 * MIN)?.kept).toBe(false);
  expect(listPastSessions('2030-01-01', '2030-01-01')).toHaveLength(3);
});

test('빠뜨린 자유 운동도 앞선 기록으로 채워 추가하고 되돌린다', () => {
  startFreeWorkout([exerciseId('벤치프레스')], T0);
  lift(T0 + MIN, { weightKg: 70 });
  finishWorkout(T0 + 2 * MIN);
  const undo = addPastFreeWorkout([exerciseId('벤치프레스')], '2030-01-05');
  const [added] = listPastSessions('2030-01-05', '2030-01-05');
  expect(added).toMatchObject({ routineId: null, startedAt: null });
  expect(getWorkout(added!.id)!.exercises[0]!.sets.map((s) => [s.weightKg, s.rpe])).toEqual([[70, null], [70, null], [70, null]]);
  undo();
  expect(listPastSessions('2030-01-05', '2030-01-05')).toEqual([]);
});

test('S7 S9 T1 T12 시작부터 끝까지: 휴식, 되돌리기, 요약', () => {
  const routine = makeRoutine('벤치프레스', '랫풀다운');
  const id = startWorkout(routine, T0);
  expect(startWorkout(routine, T0)).toBe(id);
  confirmOrder(id, T0);

  // 워밍업은 본 세트 수에 넣지 않는다
  expect(lift(T0 + MIN, { isWarmup: true, rpe: null, weightKg: 30 }).kind).toBe('RESTING');
  expect(current().sets).toHaveLength(0);

  expect(lift(T0 + 3 * MIN).kind).toBe('RESTING');
  expect(lift(T0 + 3 * MIN + 100).kind).toBe('IGNORED');
  expect(getActiveWorkout()!.state.restEndsAt).toBe(T0 + 5 * MIN);
  expect(restPhase(getActiveWorkout()!.state, T0 + 4 * MIN)).toEqual({ kind: 'RESTING', remainingSeconds: 60, remainingRatio: 0.5 });
  expect(restPhase(getActiveWorkout()!.state, T0 + 5 * MIN + 9_000).kind).toBe('DONE');
  expect(restPhase(getActiveWorkout()!.state, T0 + 5 * MIN + 10_000).kind).toBe('NONE');

  expect(undoSet(T0 + 4 * MIN)).toMatchObject({ weightKg: 60, reps: 10 });
  expect(current().sets).toHaveLength(0);
  expect(undoSet(T0 + 4 * MIN)).toBeNull();

  lift(T0 + 5 * MIN);
  lift(T0 + 7 * MIN);
  expect(current().exercise.name).toBe('랫풀다운');
  lift(T0 + 9 * MIN, { weightKg: 50 });
  expect(lift(T0 + 11 * MIN, { weightKg: 50 })).toEqual({ kind: 'FINISHED', sessionId: id });
  expect(getActiveWorkout()).toBeNull();
  expect(getSummary(id)).toMatchObject({ durationSeconds: 11 * 60, setCount: 4, volumeKg: 2200, volumeIncomplete: false });

  expect(undoFinalSet(id, T0 + 12 * MIN)).toMatchObject({ weightKg: 50 });
  expect(current().sets).toHaveLength(1);
});

test('T2 휴식 시간을 바꾸면 그 종목에 기억하고, 15초 아래로 내려가지 않는다', () => {
  startWorkout(makeRoutine('벤치프레스'), T0);
  lift(T0);
  adjustRestTimer(15, T0 + 1000);
  expect(getActiveWorkout()!.state.restEndsAt).toBe(T0 + 135_000);
  expect(current().exercise.restSeconds).toBe(135);
  updateExercise(current().exerciseId, { restSeconds: 15 });
  adjustRestTimer(-15, T0 + 2000);
  expect(getActiveWorkout()!.state.restEndsAt).toBe(T0 + 135_000);
  endRest(T0 + 3000);
  expect(restPhase(getActiveWorkout()!.state, T0 + 3000).kind).toBe('NONE');
});

test('R3 S4 순서, 건너뛰기, 교체는 오늘만 바뀌고 하던 종목은 이어서 한다', () => {
  const routine = makeRoutine('벤치프레스', '오버헤드프레스', '케이블 푸시다운');
  const id = startWorkout(routine, T0);
  const [bench, press, push] = getActiveWorkout()!.exercises.map((e) => e.id) as [string, string, string];
  lift(T0);
  reorderExercises(id, [press, push, bench], T0 + MIN);
  expect(current().id).toBe(press);

  setExerciseSkipped(current(), true, T0 + MIN);
  expect(current().id).toBe(push);

  const undo = swapExercise(current(), exerciseId('라잉 트라이셉스 익스텐션'), T0 + MIN);
  expect(current()).toMatchObject({ exercise: { name: '라잉 트라이셉스 익스텐션' }, targetSets: 2 });
  undo();
  expect(current().id).toBe(push);

  setExerciseSkipped(current(), true, T0 + MIN);
  expect(current()).toMatchObject({ id: bench, sets: [{ weightKg: 60 }] });
  expect(listRoutines().find((r) => r.id === routine)!.exercises.map((e) => e.exercise.name)).toEqual([
    '벤치프레스',
    '오버헤드프레스',
    '케이블 푸시다운',
  ]);
});

test('S14 운동 중에 넣은 종목은 고른 순서대로 맨 뒤에 붙고 루틴은 그대로다', () => {
  const routine = makeRoutine('벤치프레스', '오버헤드프레스');
  const id = startWorkout(routine, T0);
  const names = () => getActiveWorkout()!.exercises.map((e) => e.exercise.name);
  // 바꾼 종목이 자리를 함께 써도 새 종목은 그 뒤로 간다
  swapExercise(current(), exerciseId('딥스'), T0);
  lift(T0 + MIN);
  const rest = getActiveWorkout()!.state.restEndsAt;

  const undo = addExercises(id, [exerciseId('스쿼트'), exerciseId('랫풀다운')], T0 + MIN);
  expect(names().slice(-2)).toEqual(['스쿼트', '랫풀다운']);
  expect(getActiveWorkout()!.exercises.at(-1)).toMatchObject({ status: 'ACTIVE', targetSets: 3, minReps: 8, maxReps: 12 });
  expect(current().exercise.name).toBe('딥스');
  expect(listRoutines().find((r) => r.id === routine)!.exercises).toHaveLength(2);

  // 되돌려도 다른 종목의 휴식은 이어진다
  undo();
  expect(names()).not.toContain('스쿼트');
  expect(getActiveWorkout()!.state.restEndsAt).toBe(rest);
});

test('넣은 종목의 세트를 하고 되돌리면 그 세트와 휴식도 지운다', () => {
  const id = startWorkout(makeRoutine('벤치프레스'), T0);
  lift(T0);
  const undo = addExercises(id, [exerciseId('스쿼트')], T0 + MIN);
  lift(T0 + 2 * MIN);
  // 루틴의 마지막 세트를 해도 넣은 종목이 남아 끝나지 않는다
  expect(current().exercise.name).toBe('스쿼트');
  lift(T0 + 4 * MIN);
  undo();
  expect(getActiveWorkout()!.state.restEndsAt).toBeNull();
  expect(getSummary(id)!.setCount).toBe(2);
  expect(currentExercise(getActiveWorkout()!.exercises)).toBeUndefined();
});

test('S5 끝난 운동에 종목을 넣으면 이어서 하고, 되돌리면 원래 시각으로 다시 끝난다', () => {
  const routine = makeRoutine('벤치프레스');
  const id = startWorkout(routine, T0);
  lift(T0 + MIN);
  lift(T0 + 3 * MIN);
  expect(getActiveWorkout()).toBeNull();

  const undo = resumeWithExercises(id, [exerciseId('스쿼트')], T0 + 5 * MIN)!;
  expect(getActiveWorkout()!).toMatchObject({ session: { id, endedAt: null }, state: { ordered: true } });
  expect(current().exercise.name).toBe('스쿼트');
  expect(undo()).toBe(true);
  expect(getActiveWorkout()).toBeNull();
  expect(getSummary(id)).toMatchObject({ durationSeconds: 3 * 60, setCount: 2 });
  expect(getWorkout(id)!.exercises).toHaveLength(1);

  resumeWithExercises(id, [exerciseId('스쿼트')], T0 + 6 * MIN);
  lift(T0 + 7 * MIN);
  lift(T0 + 9 * MIN);
  expect(lift(T0 + 11 * MIN)).toEqual({ kind: 'FINISHED', sessionId: id });
  expect(getSummary(id)).toMatchObject({ durationSeconds: 11 * 60, setCount: 5 });
});

test('종목을 넣고 다시 연 뒤 원래 종목의 세트를 했으면, 되돌려도 운동은 이어진다', () => {
  const id = startWorkout(makeRoutine('벤치프레스'), T0);
  lift(T0);
  finishWorkout(T0 + MIN);
  const undo = resumeWithExercises(id, [exerciseId('스쿼트')], T0 + 2 * MIN)!;
  lift(T0 + 3 * MIN);
  expect(undo()).toBe(false);
  expect(getActiveWorkout()!.session.id).toBe(id);
  expect(getSummary(id)!.setCount).toBe(2);
});

test('다른 운동을 하고 있으면 끝난 운동에 종목을 넣지 않는다', () => {
  const routine = makeRoutine('벤치프레스');
  const id = startWorkout(routine, T0);
  lift(T0);
  finishWorkout(T0 + MIN);
  startWorkout(routine, T0 + 2 * MIN);
  expect(resumeWithExercises(id, [exerciseId('스쿼트')], T0 + 3 * MIN)).toBeNull();
  expect(getWorkout(id)!.exercises).toHaveLength(1);
});

test('T10 종료를 잊으면 마지막 세트를 완료한 시각으로 끝낸다', () => {
  const id = startWorkout(makeRoutine('벤치프레스'), T0);
  lift(T0 + 5 * MIN);
  expect(finishAbandonedWorkout(T0 + 5 * MIN + IDLE_FINISH_MS - 1)).toBeNull();
  expect(finishAbandonedWorkout(T0 + 5 * MIN + IDLE_FINISH_MS)).toMatchObject({ sessionId: id, kept: true });
  expect(getWorkout(id)!.session).toMatchObject({ endedAt: T0 + 5 * MIN, autoEnded: true });
  expect(reopenSession(id, T0 + 90 * MIN)).toBe(true);
  expect(getActiveWorkout()!.session).toMatchObject({ endedAt: null, autoEnded: false });
});

test('H6 중간에 끝낸 오늘 운동은 하던 종목부터 이어서 하고, 시간은 처음 시작한 시각부터 잰다', () => {
  const id = startWorkout(makeRoutine('벤치프레스', '스쿼트'), T0);
  lift(T0 + MIN);
  finishWorkout(T0 + 10 * MIN);
  const workout = getWorkout(id)!;
  expect(canResume(workout, '2030-01-01')).toBe(true);
  expect(finalSetOwner(workout.exercises)).toBeUndefined();

  expect(reopenSession(id, T0 + 60 * MIN)).toBe(true);
  expect(canResume(getWorkout(id)!, '2030-01-01')).toBe(false);
  expect(current()).toMatchObject({ exercise: { name: '벤치프레스' }, sets: [{ weightKg: 60 }] });
  lift(T0 + 61 * MIN);
  finishWorkout(T0 + 70 * MIN);
  expect(getSummary(id)).toMatchObject({ durationSeconds: 70 * 60, setCount: 2 });
  expect(listPastSessions('2030-01-01', '2030-01-01')).toHaveLength(1);
});

test('H6 모든 종목을 마친 운동은 마지막 종목을 알려 주어 더 할 것을 고르게 한다', () => {
  const id = startWorkout(makeRoutine('벤치프레스'), T0);
  lift(T0);
  lift(T0 + MIN);
  const workout = getWorkout(id)!;
  expect(canResume(workout, '2030-01-01')).toBe(true);
  const owner = finalSetOwner(workout.exercises)!;
  expect(owner.exercise.name).toBe('벤치프레스');
  expect(resumeWithSet(id, owner, T0 + 60 * MIN)).toBeTruthy();
  expect(current().targetSets).toBe(3);
});

test('H6 어제 이전 운동, 지운 운동, 나중에 추가한 운동은 이어서 하지 않고, 자정을 넘기면 시작한 날의 운동이다', () => {
  const routine = makeRoutine('벤치프레스');
  const late = new Date(2030, 0, 1, 23, 50).getTime();
  const id = startWorkout(routine, late);
  lift(late);
  finishWorkout(late + 20 * MIN);
  expect(canResume(getWorkout(id)!, '2030-01-02')).toBe(false);
  expect(canResume(getWorkout(id)!, '2030-01-01')).toBe(true);
  const undo = deleteWorkout(id);
  expect(canResume(getWorkout(id)!, '2030-01-01')).toBe(false);
  undo();
  expect(canResume(getWorkout(id)!, '2030-01-01')).toBe(true);

  addPastWorkout(routine, '2030-01-02');
  const [added] = listPastSessions('2030-01-02', '2030-01-02');
  expect(canResume(getWorkout(added!.id)!, '2030-01-02')).toBe(false);
});

test('H6 다른 운동을 하고 있으면 끝낸 운동을 다시 열지 않는다', () => {
  const routine = makeRoutine('벤치프레스');
  const id = startWorkout(routine, T0);
  lift(T0);
  finishWorkout(T0 + MIN);
  const now = startWorkout(routine, T0 + 2 * MIN);
  expect(reopenSession(id, T0 + 3 * MIN)).toBe(false);
  expect(getActiveWorkout()!.session.id).toBe(now);
  expect(getWorkout(id)!.session.endedAt).toBe(T0 + MIN);
});

test('한 세트도 하지 않은 운동은 남기지 않고 다음 차례도 바꾸지 않는다', () => {
  const a = makeRoutine('벤치프레스');
  makeRoutine('스쿼트');
  startWorkout(a, T0);
  const result = finishWorkout(T0 + MIN)!;
  expect(result.kept).toBe(false);
  expect(getNextRoutineId()).toBe(a);
  expect(result.undo()).toBe(true);
  expect(current().exercise.name).toBe('벤치프레스');
});

test('S6 다음 세트는 방금 세트로, 다음 운동의 첫 세트는 지난번 첫 세트로 채운다', () => {
  const plan = () => planSet(getActiveWorkout()!, current(), getExerciseHistory(current().exerciseId, getActiveWorkout()!.session.id), {});
  startWorkout(makeRoutine('벤치프레스'), T0);
  expect(plan()).toMatchObject({ weightKg: 20, reps: 8 });
  lift(T0 + MIN, { weightKg: 62.5, reps: 11 });
  expect(plan()).toMatchObject({ index: 1, weightKg: 62.5, reps: 11 });
  lift(T0 + 5 * MIN, { weightKg: 62.5, reps: 9 });
  expect(getActiveWorkout()).toBeNull();

  startFreeWorkout([exerciseId('벤치프레스')], T0 + 60 * MIN);
  expect(plan()).toMatchObject({ index: 0, weightKg: 62.5, reps: 11 });
  lift(T0 + 61 * MIN, { weightKg: 65, reps: 10 });
  expect(plan()).toMatchObject({ index: 1, weightKg: 65, reps: 10 });
});

test('C3 운동 중에 유산소를 기록해도 운동과 휴식은 이어지고, 세트 없이 끝내면 유산소만 남는다', () => {
  const id = startWorkout(makeRoutine('벤치프레스'), T0);
  const cardio = { kind: 'STAIR_CLIMBER', date: '2030-01-01', sessionId: id, durationSeconds: 1200, distanceMeters: null, speedLevel: 7, incline: null, resistance: null } as const;
  lift(T0 + MIN);
  const { restEndsAt } = getActiveWorkout()!.state;
  vi.useFakeTimers({ now: T0 + 50 * MIN });
  const undoCardio = saveCardio(cardio, null);
  vi.useRealTimers();
  // 유산소도 입력이라 그때부터 다시 한 시간을 잰다.
  expect(getActiveWorkout()!.state).toMatchObject({ restEndsAt, lastInputAt: T0 + 50 * MIN });
  expect(finishAbandonedWorkout(T0 + 70 * MIN)).toBeNull();
  const linked = () => db.select().from(schema.workoutCardio).all().filter((c) => c.sessionId === id && !c.deleted);
  expect(linked()).toHaveLength(1);
  undoCardio();
  expect(linked()).toHaveLength(0);

  saveCardio(cardio, null);
  undoSet();
  const result = finishWorkout(T0 + 80 * MIN)!;
  expect(result.kept).toBe(false);
  expect(linked()).toHaveLength(0);
  expect(db.select().from(schema.workoutCardio).all().filter((c) => !c.deleted)).toMatchObject([{ sessionId: null, speedLevel: 7 }]);
  expect(result.undo()).toBe(true);
  expect(linked()).toHaveLength(1);
});

test('지난 운동은 최근 것부터 모으고, 되돌린 세트와 지금 운동은 뺀다', () => {
  const routine = makeRoutine('벤치프레스');
  for (const [day, weightKg] of [[0, 60], [2, 62.5]] as const) {
    const t = T0 + day * 24 * 60 * MIN;
    startWorkout(routine, t);
    lift(t, { isWarmup: true, weightKg: 30 });
    lift(t + MIN, { weightKg: 100 });
    undoSet(t + MIN);
    lift(t + 2 * MIN, { weightKg });
    lift(t + 3 * MIN, { weightKg });
  }
  const now = startWorkout(routine, T0 + 4 * 24 * 60 * MIN);
  lift(T0 + 4 * 24 * 60 * MIN);
  const history = getExerciseHistory(exerciseId('벤치프레스'), now);
  expect(history.map((h) => h.sets.map((s) => s.weightKg))).toEqual([[62.5, 62.5], [60, 60]]);
  expect(history[0]!.warmups).toEqual([{ weightKg: 30, reps: 10 }]);
});

test('H4 빠뜨린 운동은 그날보다 앞선 기록으로 채우고 시간과 RPE 는 비운다', () => {
  const routine = makeRoutine('벤치프레스');
  for (const [day, weightKg] of [[0, 60], [4, 80]] as const) {
    startWorkout(routine, T0 + day * 24 * 60 * MIN);
    lift(T0 + day * 24 * 60 * MIN, { weightKg });
    lift(T0 + day * 24 * 60 * MIN + MIN, { weightKg, reps: 9 });
  }
  const undo = addPastWorkout(routine, '2030-01-03');
  const [added] = listPastSessions('2030-01-03', '2030-01-03');
  expect(added).toMatchObject({ startedAt: null, endedAt: null });
  expect(getActiveWorkout()).toBeNull();
  expect(getWorkout(added!.id)!.exercises[0]!.sets).toMatchObject([
    { weightKg: 60, reps: 10, rpe: null, completedAt: null },
    { weightKg: 60, reps: 9, rpe: null, completedAt: null },
  ]);
  undo();
  expect(listPastSessions('2030-01-03', '2030-01-03')).toEqual([]);
  expect(getExerciseHistory(exerciseId('벤치프레스'), '')).toHaveLength(2);
});

test('운동을 지우면 세트도 지우고 유산소는 따로 남기며, 모두 되돌릴 수 있다', () => {
  const id = startWorkout(makeRoutine('벤치프레스'), T0);
  lift(T0);
  lift(T0 + MIN);
  const [set] = getWorkout(id)!.exercises[0]!.sets;
  updateSet(set!.id, { weightKg: 65 });
  const cardio = createCardio({
    kind: 'TREADMILL', date: '2030-01-01', sessionId: id,
    durationSeconds: 1800, distanceMeters: 5000, speedLevel: null, incline: null, resistance: null,
  });
  const undo = deleteWorkout(id);
  expect(getExerciseHistory(exerciseId('벤치프레스'), '')).toEqual([]);
  expect(getCardio(cardio)!.sessionId).toBeNull();
  undo();
  expect(getExerciseHistory(exerciseId('벤치프레스'), '')[0]!.sets.map((s) => s.weightKg)).toEqual([65, 60]);
  expect(getCardio(cardio)!.sessionId).toBe(id);
});

test('고칠 때마다 revision 이 1씩 늘고, 지우면 표시만 남는다', () => {
  startWorkout(makeRoutine('벤치프레스'), T0);
  lift(T0);
  const { restSetId } = getActiveWorkout()!.state;
  undoSet(T0 + 1000);
  const row = db.select().from(schema.workoutSet).where(eq(schema.workoutSet.id, restSetId!)).get();
  expect(row).toMatchObject({ revision: 2, deleted: true, uploadedRevision: 0 });
});

test('S10 오늘 세트를 늘리거나 줄이면 그날 목표만 바뀌고 휴식은 이어진다', () => {
  const routine = makeRoutine('벤치프레스', '랫풀다운');
  const id = startWorkout(routine, T0);
  const bench = current().id;
  const routineBefore = db.select().from(schema.workoutRoutineExercise).all();
  lift(T0 + MIN);
  lift(T0 + 3 * MIN);
  expect(current().exercise.name).toBe('랫풀다운');

  // 다 채우고 쉬는 중에 더하면 그 종목의 다음 세트로 돌아온다.
  const rest = getActiveWorkout()!.state;
  const added = changeTargetSets(bench, 1, T0 + 3 * MIN + 5000)!;
  expect(added.targetSets).toBe(3);
  expect(current().id).toBe(bench);
  expect(getActiveWorkout()!.state).toMatchObject({ restStartedAt: rest.restStartedAt, restEndsAt: rest.restEndsAt, restSetId: rest.restSetId });
  added.undo();
  expect(current().exercise.name).toBe('랫풀다운');

  changeTargetSets(bench, 1, T0 + 4 * MIN);
  lift(T0 + 5 * MIN);
  expect(undoSet(T0 + 5 * MIN + 1000)).toMatchObject({ setNumber: 3 });
  expect(current()).toMatchObject({ id: bench, targetSets: 3 });
  // 한 세트보다 적게 줄이지 않고, 줄이면 건너뜀 없이 다음 종목으로 간다.
  expect(changeTargetSets(bench, -1, T0 + 6 * MIN)?.targetSets).toBe(2);
  expect(changeTargetSets(bench, -1, T0 + 6 * MIN)).toBeNull();
  expect(getWorkout(id)!.exercises[0]).toMatchObject({ status: 'ACTIVE', targetSets: 2 });
  const row = current().id;
  expect(changeTargetSets(row, -1, T0 + 6 * MIN)?.targetSets).toBe(1);
  expect(changeTargetSets(row, -1, T0 + 6 * MIN)).toBeNull();
  for (let i = 1; i < 100; i++) changeTargetSets(row, 1, T0 + 6 * MIN);
  expect(current().targetSets).toBe(100);
  expect(changeTargetSets(row, 1, T0 + 6 * MIN)).toBeNull();

  finishWorkout(T0 + 7 * MIN);
  expect(getSummary(id)!.setCount).toBe(2);
  expect(db.select().from(schema.workoutRoutineExercise).all()).toEqual(routineBefore);
  startWorkout(routine, T0 + 60 * MIN);
  expect(current().targetSets).toBe(2);
});

test('마지막 세트로 끝난 운동도 세트를 지우지 않고 한 세트 더 할 수 있다', () => {
  const id = startWorkout(makeRoutine('벤치프레스'), T0);
  lift(T0 + MIN);
  lift(T0 + 3 * MIN);
  const item = getWorkout(id)!.exercises[0]!;
  const undo = resumeWithSet(id, item, T0 + 4 * MIN)!;
  expect(current()).toMatchObject({ targetSets: 3, sets: [{ setNumber: 1 }, { setNumber: 2 }] });
  expect(undo()).toBe(true);
  expect(getActiveWorkout()).toBeNull();
  expect(getWorkout(id)).toMatchObject({ session: { endedAt: T0 + 3 * MIN }, exercises: [{ targetSets: 2 }] });

  const later = resumeWithSet(id, item, T0 + 5 * MIN)!;
  expect(lift(T0 + 6 * MIN)).toEqual({ kind: 'FINISHED', sessionId: id });
  expect(later()).toBe(false);
  expect(getSummary(id)).toMatchObject({ setCount: 3, durationSeconds: 6 * 60 });
});

test('S8 S11 본 세트의 무게를 바꾸면 워밍업의 절반 무게와 휴식 뒤 다음 세트에도 쓴다', () => {
  const id = startWorkout(makeRoutine('벤치프레스'), T0);
  const item = current();
  const plan = () => planSet(getActiveWorkout()!, current(), [], useSetDraft.getState().drafts);
  useSetDraft.getState().set(setKey(item.id, false, 0), { weightKg: 62.5, reps: undefined });
  db.update(schema.localWorkoutState).set({ warmupCounts: { [item.id]: 2 } }).run();
  expect(plan()).toMatchObject({ isWarmup: true, weightKg: 32.5 });
  // 워밍업의 값을 따로 고쳐도 본 세트의 무게는 남는다.
  useSetDraft.getState().set(plan().key, { weightKg: 40 });
  lift(T0 + MIN, { isWarmup: true, weightKg: 40, rpe: null });
  expect(plan()).toMatchObject({ isWarmup: true, index: 1, weightKg: 32.5 });
  lift(T0 + 2 * MIN, { isWarmup: true, weightKg: 32.5, rpe: null });
  expect(describeNext(getActiveWorkout()!, () => [], useSetDraft.getState().drafts)).toBe('벤치프레스 · 62.5kg × 8');

  lift(T0 + 3 * MIN, { weightKg: 62.5 });
  useSetDraft.getState().set(plan().key, { weightKg: 70 });
  restoreDraft(undoSet(T0 + 3 * MIN + 1000)!);
  expect(plan()).toMatchObject({ index: 0, weightKg: 62.5, reps: 10 });
  lift(T0 + 5 * MIN, { weightKg: 60 });
  expect(plan()).toMatchObject({ index: 1, weightKg: 60 });
  expect(getWorkout(id)!.exercises[0]!.sets).toHaveLength(1);
});

test('기기 시각을 뒤로 돌려도 세트를 기록하고 휴식에 멈춰 있지 않는다', () => {
  startWorkout(makeRoutine('벤치프레스', '랫풀다운'), T0);
  lift(T0 + 30 * MIN);
  expect(lift(T0 + 30 * MIN + 300)).toEqual({ kind: 'IGNORED' });
  expect(restPhase(getActiveWorkout()!.state, T0 + 30 * MIN - 200).kind).toBe('RESTING');
  expect(restPhase(getActiveWorkout()!.state, T0 + 15 * MIN).kind).toBe('NONE');
  expect(lift(T0 + 15 * MIN)).toEqual({ kind: 'RESTING' });
  expect(restPhase(getActiveWorkout()!.state, T0 + 15 * MIN).kind).toBe('RESTING');
});
