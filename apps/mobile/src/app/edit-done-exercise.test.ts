import { eq, sql } from 'drizzle-orm';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { listExercises, seedExercises } from '@/entities/exercise';
import { listPending } from '@/entities/sync-record';
import { currentExercise, getActiveWorkout, getSummary, isRemaining } from '@/entities/workout';
import { getExerciseHistory, updateSet } from '@/entities/workout-set';
import { completeSet, undoSet } from '@/features/complete-set';
import { adjustRestTimer } from '@/features/control-rest-timer';
import { addDoneSet, removeDoneSet } from '@/features/edit-past-workout';
import { finishWorkout } from '@/features/finish-workout';
import { setExerciseSkipped } from '@/features/skip-exercise';
import { startFreeWorkout } from '@/features/start-workout';
import { db, migrateDatabase, schema } from '@/shared/db';

const T0 = new Date(2030, 0, 1, 19).getTime();
const MIN = 60_000;

const idOf = (name: string) => listExercises().find((e) => e.name === name)!.id;
const active = () => getActiveWorkout()!;
const [bench, squat] = [() => active().exercises[0]!, () => active().exercises[1]!];
const reps = () => bench().sets.map((s) => s.reps);
const current = () => currentExercise(active().exercises)?.exercise.name;
const rest = () => {
  const { restStartedAt, restEndsAt, restSetId } = active().state;
  return { restStartedAt, restEndsAt, restSetId };
};
const lift = (count: number) => {
  completeSet({ sessionExerciseId: currentExercise(active().exercises)!.id, weightKg: 60, reps: count, isWarmup: false, rpe: 8 }, Date.now());
  vi.advanceTimersByTime(MIN);
};

beforeAll(migrateDatabase);
beforeEach(() => {
  vi.useFakeTimers({ now: T0, toFake: ['Date'] });
  const s = schema;
  for (const t of [s.localWorkoutState, s.workoutSet, s.workoutSessionExercise, s.workoutSession, s.workoutExercise]) db.delete(t).run();
  seedExercises();
  // 벤치프레스를 끝내고 스쿼트로 넘어가 쉬는 중이다.
  startFreeWorkout([idOf('벤치프레스'), idOf('스쿼트')], T0);
  for (const n of [10, 9, 8]) lift(n);
  expect(current()).toBe('스쿼트');
});

test('S15 끝낸 종목의 세트를 고치고, 지우고, 더해도 하던 종목과 휴식은 그대로다', () => {
  const before = [rest(), squat()];
  updateSet(bench().sets[0]!.id, { weightKg: 62.5, reps: 11 });
  expect(bench().sets[0]).toMatchObject({ weightKg: 62.5, reps: 11, rpe: 8 });

  const undoRemove = removeDoneSet(bench(), bench().sets[1]!);
  expect([reps(), isRemaining(bench()), current()]).toEqual([[11, 8], false, '스쿼트']);
  undoRemove();
  expect([reps(), bench().targetSets, current()]).toEqual([[11, 9, 8], 3, '스쿼트']);

  const added = addDoneSet(active().session, bench());
  expect(bench().sets[3]).toMatchObject({ id: added.setId, weightKg: 60, reps: 8, rpe: null, completedAt: null });
  expect([isRemaining(bench()), current()]).toEqual([false, '스쿼트']);
  added.undo();
  expect([reps(), bench().targetSets]).toEqual([[11, 9, 8], 3]);
  expect([rest(), squat()]).toEqual(before);
});

test('S15 고친 세트는 요약과 다음 운동의 지난 기록, 서버에 보낼 기록에 그대로 쓰인다', () => {
  const [first, second] = bench().sets;
  db.update(schema.workoutSet).set({ uploadedRevision: sql`revision` }).run();
  updateSet(first!.id, { weightKg: 70, reps: 5 });
  removeDoneSet(bench(), second!);
  const { setId } = addDoneSet(active().session, bench());
  const pending = listPending({ skipRejected: false }).filter((r) => r.type === 'workout_set');
  expect(new Set(pending.map((r) => r.id))).toEqual(new Set([first!.id, second!.id, setId]));

  const id = active().session.id;
  finishWorkout();
  expect(getSummary(id)).toMatchObject({ setCount: 3, volumeKg: 70 * 5 + 60 * 8 + 60 * 8 });
  expect(getExerciseHistory(idOf('벤치프레스'), '')[0]!.sets).toEqual([
    { weightKg: 70, reps: 5 },
    { weightKg: 60, reps: 8 },
    { weightKg: 60, reps: 8 },
  ]);
});

test('쉬는 동안 방금 끝낸 세트를 지워도 휴식을 조절할 수 있고, 두 번 되돌리지 않는다', () => {
  const before = rest();
  const undo = removeDoneSet(bench(), bench().sets[2]!);
  adjustRestTimer(15);
  expect(rest()).toEqual({ ...before, restEndsAt: before.restEndsAt! + 15_000 });
  expect(undoSet()).toBeNull();
  expect(rest().restEndsAt).not.toBeNull();
  undo();
  expect(undoSet()).toMatchObject({ reps: 8 });
  expect([reps(), current()]).toEqual([[10, 9], '벤치프레스']);
});

test('본 세트를 모두 지우면 건너뛴 종목이 되고, 다시 하거나 되돌릴 수 있다', () => {
  for (let i = 0; i < 2; i++) removeDoneSet(bench(), bench().sets[0]!);
  const undo = removeDoneSet(bench(), bench().sets[0]!);
  expect([bench().status, reps(), current()]).toEqual(['SKIPPED', [], '스쿼트']);
  undo();
  expect([bench().status, reps(), current()]).toEqual(['ACTIVE', [8], '스쿼트']);
  removeDoneSet(bench(), bench().sets[0]!);
  setExerciseSkipped(bench(), false);
  expect(current()).toBe('벤치프레스');
});

test('세트를 고치는 것도 입력이라 자동 종료를 미룬다', () => {
  vi.advanceTimersByTime(20 * MIN);
  removeDoneSet(bench(), bench().sets[0]!);
  expect(db.select().from(schema.localWorkoutState).where(eq(schema.localWorkoutState.sessionId, active().session.id)).get()!.lastInputAt).toBe(Date.now());
});
