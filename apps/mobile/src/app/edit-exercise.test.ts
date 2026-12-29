import { beforeAll, beforeEach, expect, test } from 'vitest';

import { createExercise, findSameName, getExercise, listExercises, listHiddenExercises, seedExercises } from '@/entities/exercise';
import { addRoutineExercises, createRoutine, listRoutines } from '@/entities/routine';
import { getActiveWorkout, getWorkout, listPastSessions } from '@/entities/workout';
import { addPastWorkout } from '@/features/add-past-workout';
import { hideExercise, planHide, saveExercise, unhideExercise } from '@/features/edit-exercise/model/edit-exercise';
import { startWorkout } from '@/features/start-workout';
import { db, migrateDatabase, schema } from '@/shared/db';

const idOf = (name: string) => listExercises().find((e) => e.name === name)!.id;
const edit = (id: string, over: object) => {
  const { name, bodyPart, restSeconds, incrementKg, barWeightKg } = getExercise(id);
  return saveExercise(id, { name, bodyPart, restSeconds, incrementKg, barWeightKg, ...over });
};
const routines = () => listRoutines().map((r) => [r.name, r.exercises.map((e) => e.exercise.name)]);

beforeAll(migrateDatabase);
beforeEach(() => {
  const s = schema;
  for (const t of [s.localWorkoutState, s.workoutSet, s.workoutSessionExercise, s.workoutSession, s.workoutRoutineExercise, s.workoutRoutine, s.workoutExercise]) db.delete(t).run();
  seedExercises();
});

test('종목을 고치면 지난 기록과 루틴에 새 이름으로 나오고, 되돌릴 수 있다', () => {
  const id = createExercise({ name: '밴치프레스', bodyPart: 'CHEST', equipment: 'BARBELL' });
  const routine = createRoutine([id, idOf('랫풀다운')]);
  addPastWorkout(routine, '2030-01-01');
  const setsBefore = db.select().from(schema.workoutSet).all();

  const undo = edit(id, { name: ' 벤치 2 ', bodyPart: 'SHOULDERS', restSeconds: 90, incrementKg: 1, barWeightKg: 15 });
  expect(getExercise(id)).toMatchObject({ id, name: '벤치 2', bodyPart: 'SHOULDERS', restSeconds: 90, incrementKg: 1, barWeightKg: 15, revision: 2 });
  expect(routines()).toEqual([['어깨·등', ['벤치 2', '랫풀다운']]]);
  const [session] = listPastSessions('2030-01-01', '2030-01-01');
  expect(getWorkout(session!.id)!.exercises[0]!.exercise.name).toBe('벤치 2');
  expect(db.select().from(schema.workoutSet).all()).toEqual(setsBefore);

  undo();
  expect(getExercise(id)).toMatchObject({ name: '밴치프레스', bodyPart: 'CHEST', restSeconds: 120, barWeightKg: 20 });
  expect(routines()[0]![0]).toBe('가슴·등');
});

test('R6 빈 이름과 이미 있는 이름은 막고, 숨긴 종목의 이름도 막는다', () => {
  const id = idOf('벤치프레스');
  expect(() => edit(id, { name: '  ' })).toThrow();
  expect(() => edit(id, { name: ' 스쿼트 ' })).toThrow();
  expect(findSameName('벤치프레스', id)).toBeUndefined();
  const squat = idOf('스쿼트');
  hideExercise(squat);
  expect(findSameName('스쿼트')).toMatchObject({ id: squat, deleted: true });
  // 전부터 이름이 같던 종목은 다른 값을 고칠 수 있다.
  const twin = createExercise({ name: '벤치프레스', bodyPart: 'CHEST', equipment: 'BARBELL' });
  edit(twin, { restSeconds: 60 });
  expect(getExercise(twin).restSeconds).toBe(60);
});

test('R7 R8 종목을 숨기면 목록과 루틴에서 빠지고 기록과 지금 운동에는 남는다', () => {
  const [bench, row] = [idOf('벤치프레스'), idOf('랫풀다운')];
  const a = createRoutine([bench, row]);
  const only = createRoutine([bench]);
  addPastWorkout(a, '2030-01-01');
  expect(planHide(bench)).toMatchObject({ routines: [{ id: a }, { id: only }], onlyIn: [{ id: only }] });
  expect(() => hideExercise(bench)).toThrow();
  addRoutineExercises(only, [idOf('스쿼트')]);
  startWorkout(a);

  const before = routines();
  const undo = hideExercise(bench);
  expect(listExercises().some((e) => e.id === bench)).toBe(false);
  expect(listHiddenExercises().map((e) => e.id)).toEqual([bench]);
  expect(routines()).toEqual([['등', ['랫풀다운']], ['하체', ['스쿼트']]]);
  expect(getActiveWorkout()!.exercises.map((e) => e.exercise.name)).toEqual(['벤치프레스', '랫풀다운']);
  const [session] = listPastSessions('2030-01-01', '2030-01-01');
  expect(getWorkout(session!.id)!.exercises[0]!.sets.length).toBeGreaterThan(0);

  undo();
  expect(routines()).toEqual(before);
  hideExercise(bench);
  const hideAgain = unhideExercise(bench);
  expect(listExercises().some((e) => e.id === bench)).toBe(true);
  expect(routines()[0]![1]).toEqual(['랫풀다운']);
  hideAgain();
  expect(listHiddenExercises()).toHaveLength(1);
});
