import { beforeAll, beforeEach, expect, test } from 'vitest';

import { getExercise, listExercises, seedExercises } from '@/entities/exercise';
import { createRoutine, deleteRoutine } from '@/entities/routine';
import { getActiveWorkout, getSummary, getWorkout, listPastSessions } from '@/entities/workout';
import { getExerciseHistory, getSet, listWorkSets, updateSet } from '@/entities/workout-set';
import { addPastWorkout } from '@/features/add-past-workout';
import { addPastExercises, addPastSet, removePastExercise, removePastSet, setsToReweigh, swapPastExercise } from '@/features/edit-past-workout';
import { startWorkout } from '@/features/start-workout';
import { db, migrateDatabase, schema } from '@/shared/db';

const idOf = (name: string) => listExercises().find((e) => e.name === name)!.id;
const session = (date: string) => listPastSessions(date, date)[0]!;
const items = (date: string) => getWorkout(session(date).id)!.exercises;
const sets = (date: string) => items(date).map((e) => [e.exercise.name, ...[...e.warmups, ...e.sets].map((s) => `${s.isWarmup ? 'w' : ''}${s.weightKg}x${s.reps}`)]);
const DAY = '2030-01-08';

beforeAll(migrateDatabase);
beforeEach(() => {
  const s = schema;
  for (const t of [s.localWorkoutState, s.workoutSet, s.workoutSessionExercise, s.workoutSession, s.workoutRoutineExercise, s.workoutRoutine]) db.delete(t).run();
  seedExercises();
  addPastWorkout(createRoutine([idOf('벤치프레스')]), DAY);
  const [a, b, c] = items(DAY)[0]!.sets;
  updateSet(a!.id, { weightKg: 60, reps: 10, rpe: 8 });
  updateSet(b!.id, { weightKg: 60, reps: 9 });
  updateSet(c!.id, { deleted: true });
});

test('H1 H3 세트를 더하면 직전 세트로 채우고, 운동의 시각과 루틴은 그대로다', () => {
  const [before, routines] = [session(DAY), db.select().from(schema.workoutRoutine).all()];
  const volume = getSummary(before.id)!.volumeKg;
  const { setId, undo } = addPastSet(before, items(DAY)[0]!, false);
  expect(getSet(setId)).toMatchObject({ weightKg: 60, reps: 9, rpe: null, completedAt: null, setNumber: 3 });
  expect(getSummary(before.id)!.volumeKg).toBe(volume + 540);
  expect(addPastSet(before, items(DAY)[0]!, true)).toBeTruthy();
  expect(sets(DAY)).toEqual([['벤치프레스', 'w30x10', '60x10', '60x9', '60x9']]);
  expect(new Set(items(DAY).flatMap((e) => [...e.warmups, ...e.sets]).map((s) => s.setNumber)).size).toBe(4);
  undo();
  expect(sets(DAY)).toEqual([['벤치프레스', 'w30x10', '60x10', '60x9']]);
  expect(session(DAY)).toEqual(before);
  expect(db.select().from(schema.workoutRoutine).all()).toEqual(routines);
});

test('더한 종목은 그날보다 앞선 기록으로만 채우고, 되돌리면 남지 않는다', () => {
  const [squat, fly] = [idOf('스쿼트'), idOf('덤벨 플라이')];
  for (const [date, kg] of [['2030-01-01', 80], ['2030-01-20', 100]] as const) {
    addPastWorkout(createRoutine([squat]), date);
    for (const s of items(date)[0]!.sets) updateSet(s.id, { weightKg: kg, reps: 7 });
  }
  const { setId, undo } = addPastExercises(session(DAY), [squat, fly]);
  expect(sets(DAY)).toEqual([['벤치프레스', '60x10', '60x9'], ['스쿼트', '80x7'], ['덤벨 플라이', '10x8']]);
  expect(getSet(setId)).toMatchObject({ weightKg: 80 });
  addPastSet(session(DAY), items(DAY)[1]!, false);
  undo();
  expect(sets(DAY)).toEqual([['벤치프레스', '60x10', '60x9']]);
  expect(listWorkSets(squat).some((s) => s.date === DAY)).toBe(false);
});

test('H5 종목을 바꾸면 세트가 새 종목으로 옮겨 가 성장과 다음 무게에 쓰인다', () => {
  const [bench, dumbbell] = [idOf('벤치프레스'), idOf('덤벨 플라이')];
  const volume = getSummary(session(DAY).id)!.volumeKg;
  const undo = swapPastExercise(items(DAY)[0]!, dumbbell);
  expect(sets(DAY)).toEqual([['덤벨 플라이', '60x10', '60x9']]);
  expect(items(DAY)[0]!.sets[0]!.rpe).toBe(8);
  expect([listWorkSets(bench).length, listWorkSets(dumbbell).length]).toEqual([0, 2]);
  expect(getExerciseHistory(dumbbell, '')[0]).toMatchObject({ date: DAY, sets: [{ weightKg: 60 }, { weightKg: 60 }] });
  expect(getSummary(session(DAY).id)!.volumeKg).toBe(volume * 2);
  undo();
  expect([listWorkSets(bench).length, listWorkSets(dumbbell).length]).toEqual([2, 0]);
});

test('종목을 빼거나 마지막 세트를 지우면 세트 없는 종목이 남지 않는다', () => {
  const before = sets(DAY);
  const undoRemove = removePastExercise(items(DAY)[0]!);
  expect(items(DAY)).toEqual([]);
  // 딸린 세트도 지웠다고 올려야 서버에 남지 않는다.
  expect(db.select().from(schema.workoutSet).all().every((s) => s.deleted)).toBe(true);
  undoRemove();
  expect(sets(DAY)).toEqual(before);

  removePastSet(items(DAY)[0]!, items(DAY)[0]!.sets[0]!);
  expect(sets(DAY)).toEqual([['벤치프레스', '60x9']]);
  const undo = removePastSet(items(DAY)[0]!, items(DAY)[0]!.sets[0]!);
  expect(items(DAY)).toEqual([]);
  expect(session(DAY)).toBeTruthy();
  undo();
  expect(sets(DAY)).toEqual([['벤치프레스', '60x9']]);
});

test('운동하는 중에 루틴을 지운 지난 운동을 고쳐도 지금 운동은 그대로다', () => {
  const routine = createRoutine([idOf('풀업')]);
  startWorkout(routine);
  deleteRoutine(session(DAY).routineId!);
  const active = getActiveWorkout();
  addPastSet(session(DAY), items(DAY)[0]!, false);
  addPastExercises(session(DAY), [idOf('풀업')]);
  swapPastExercise(items(DAY)[0]!, idOf('스쿼트'));
  removePastExercise(items(DAY)[0]!);
  expect(getActiveWorkout()).toEqual(active);
  expect(sets(DAY)).toEqual([['풀업', '0x8']]);
});

test('H2 음수 무게가 있으면 맨몸이 아닌 종목으로는 무게를 다시 적어야 바꾸고, 되돌리면 무게도 돌아온다', () => {
  const [pullUp, bench] = [idOf('풀업'), idOf('벤치프레스')];
  swapPastExercise(items(DAY)[0]!, pullUp);
  const [first, second] = items(DAY)[0]!.sets;
  updateSet(first!.id, { weightKg: -10 });
  const item = items(DAY)[0]!;
  expect(setsToReweigh(item, getExercise(bench)).map((s) => s.id)).toEqual([first!.id]);
  expect(setsToReweigh(item, getExercise(idOf('딥스')))).toEqual([]);
  expect(() => swapPastExercise(item, bench)).toThrow();
  expect(() => swapPastExercise(item, bench, { [first!.id]: -5 })).toThrow();
  expect(() => swapPastExercise(item, bench, { [second!.id]: 5 })).toThrow();
  expect(sets(DAY)).toEqual([['풀업', '-10x10', '60x9']]);
  const undo = swapPastExercise(item, bench, { [first!.id]: 50 });
  expect(sets(DAY)).toEqual([['벤치프레스', '50x10', '60x9']]);
  undo();
  expect(sets(DAY)).toEqual([['풀업', '-10x10', '60x9']]);
  swapPastExercise(item, idOf('딥스'));
  expect(sets(DAY)).toEqual([['딥스', '-10x10', '60x9']]);
});

test('종목을 고르는 동안 되돌리기로 음수 무게가 돌아오면 다시 적지 않고는 바꾸지 않는다', () => {
  const [dips, bench] = [idOf('딥스'), idOf('벤치프레스')];
  swapPastExercise(items(DAY)[0]!, dips);
  const all = items(DAY)[0]!.sets;
  for (const s of all) updateSet(s.id, { weightKg: -20 });
  // 하나를 지우고 고르는 사이에 되살림
  const undoRemove = removePastSet(items(DAY)[0]!, all[0]!);
  const picked = items(DAY)[0]!;
  undoRemove();
  expect(setsToReweigh(picked, getExercise(bench)).map((s) => s.id)).toEqual(all.map((s) => s.id));
  expect(() => swapPastExercise(picked, bench, { [all[1]!.id]: 40 })).toThrow();
  // 양수로 고치고 고르는 사이에 음수로 되돌림
  for (const s of all) updateSet(s.id, { weightKg: 20 });
  const positive = items(DAY)[0]!;
  updateSet(all[0]!.id, { weightKg: -20 });
  expect(() => swapPastExercise(positive, bench)).toThrow();
  expect(sets(DAY)).toEqual([['딥스', '-20x10', '20x9']]);
  swapPastExercise(positive, bench, { [all[0]!.id]: 40 });
  expect(sets(DAY)).toEqual([['벤치프레스', '40x10', '20x9']]);
});

test('음수 워밍업도 무게를 다시 적어야 바꾼다', () => {
  swapPastExercise(items(DAY)[0]!, idOf('딥스'));
  const { setId } = addPastSet(session(DAY), items(DAY)[0]!, true);
  updateSet(setId, { weightKg: -30 });
  expect(setsToReweigh(items(DAY)[0]!, getExercise(idOf('벤치프레스'))).map((s) => s.id)).toEqual([setId]);
  expect(() => swapPastExercise(items(DAY)[0]!, idOf('벤치프레스'))).toThrow();
});
