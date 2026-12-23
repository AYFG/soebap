import { queryOptions } from '@tanstack/react-query';
import { and, asc, desc, eq, max } from 'drizzle-orm';

import { getExercise, type Exercise } from '@/entities/exercise/@x/routine';
import { db, insertRow, schema, transact, updateRow } from '@/shared/db';

import { nextRoutine, routineName, sortByBodyPart } from '../model/rules';

const { workoutRoutine, workoutRoutineExercise, workoutSession, workoutExercise } = schema;

export type RoutineExercise = typeof workoutRoutineExercise.$inferSelect & { exercise: Exercise };
export type Routine = typeof workoutRoutine.$inferSelect & { exercises: RoutineExercise[] };

/** 새로 넣은 종목의 기본 목표 */
export const NEW_EXERCISE_TARGET = { targetSets: 3, minReps: 8, maxReps: 12 };

function listRoutineExercises(routineId: string): RoutineExercise[] {
  return db
    .select()
    .from(workoutRoutineExercise)
    .innerJoin(workoutExercise, eq(workoutExercise.id, workoutRoutineExercise.exerciseId))
    .where(
      and(
        eq(workoutRoutineExercise.routineId, routineId),
        eq(workoutRoutineExercise.deleted, false),
        eq(workoutExercise.deleted, false),
      ),
    )
    .orderBy(asc(workoutRoutineExercise.position))
    .all()
    .map((r) => ({ ...r.workout_routine_exercise, exercise: r.workout_exercise }));
}

export function listRoutines(): Routine[] {
  return db
    .select()
    .from(workoutRoutine)
    .where(eq(workoutRoutine.deleted, false))
    .orderBy(asc(workoutRoutine.position))
    .all()
    .map((r) => ({ ...r, exercises: listRoutineExercises(r.id) }));
}

/** 지운 루틴까지 모두. 자리는 다시 쓰지 않으므로 지난 기록의 글자를 정할 수 있다. */
export const listRoutinePositions = () =>
  db.select({ id: workoutRoutine.id, position: workoutRoutine.position }).from(workoutRoutine).all();

/** 다음 차례의 루틴 id. 종목이 없는 루틴은 시작할 수 없으므로 건너뛴다. */
export function getNextRoutineId(): string | null {
  const last = db
    .select({ position: workoutRoutine.position })
    .from(workoutSession)
    .innerJoin(workoutRoutine, eq(workoutRoutine.id, workoutSession.routineId))
    .where(eq(workoutSession.deleted, false))
    .orderBy(desc(workoutSession.date), desc(workoutSession.startedAt), desc(workoutSession.id))
    .limit(1)
    .get();
  const startable = listRoutines().filter((r) => r.exercises.length > 0);
  return nextRoutine(startable, last?.position ?? null)?.id ?? null;
}

function rename(routineId: string): void {
  const name = routineName(listRoutineExercises(routineId).map((e) => e.exercise.bodyPart));
  // 종목을 모두 빼면 마지막 이름을 둔다. 서버는 빈 이름을 받지 않는다.
  if (name !== '') updateRow(workoutRoutine, routineId, { name });
}

export function createRoutine(exerciseIds: readonly string[]): string {
  if (exerciseIds.length === 0) throw new Error('종목이 하나 이상 있어야 루틴을 만들 수 있습니다');
  return transact(() => {
    // 지운 루틴의 자리도 피해야 되돌렸을 때 순서가 겹치지 않는다.
    const last = db
      .select({ value: max(workoutRoutine.position) })
      .from(workoutRoutine)
      .get();
    const name = routineName(sortByBodyPart(exerciseIds.map(getExercise)).map((e) => e.bodyPart));
    const id = insertRow(workoutRoutine, { name, position: (last?.value ?? -1) + 1 });
    insertRoutineExercises(id, exerciseIds);
    return id;
  });
}

/** 루틴과 딸린 종목을 함께 지우고, 되돌리는 함수를 돌려준다. */
export function deleteRoutine(id: string): () => void {
  const itemIds = listRoutineExercises(id).map((e) => e.id);
  const setDeleted = (deleted: boolean) =>
    transact(() => {
      updateRow(workoutRoutine, id, { deleted });
      for (const itemId of itemIds) updateRow(workoutRoutineExercise, itemId, { deleted });
    });
  setDeleted(true);
  return () => setDeleted(false);
}

function insertRoutineExercises(routineId: string, exerciseIds: readonly string[]): void {
  let position = Math.max(-1, ...listRoutineExercises(routineId).map((e) => e.position));
  for (const e of sortByBodyPart(exerciseIds.map(getExercise))) {
    insertRow(workoutRoutineExercise, { ...NEW_EXERCISE_TARGET, routineId, exerciseId: e.id, position: ++position });
  }
}

/** 종목의 부위가 바뀌면 그 종목이 든 루틴의 이름도 다시 짓는다. */
export function renameRoutinesWith(exerciseId: string): void {
  for (const r of listRoutines()) if (r.exercises.some((e) => e.exerciseId === exerciseId)) rename(r.id);
}

export function addRoutineExercises(routineId: string, exerciseIds: readonly string[]): void {
  transact(() => {
    insertRoutineExercises(routineId, exerciseIds);
    rename(routineId);
  });
}

export function setRoutineExerciseDeleted(item: { id: string; routineId: string }, deleted: boolean): void {
  transact(() => {
    updateRow(workoutRoutineExercise, item.id, { deleted });
    rename(item.routineId);
  });
}

export function updateRoutineExercise(
  id: string,
  values: Partial<Pick<RoutineExercise, 'targetSets' | 'minReps' | 'maxReps'>>,
): void {
  updateRow(workoutRoutineExercise, id, values);
}

export function reorderRoutineExercises(routineId: string, orderedIds: readonly string[]): void {
  transact(() => {
    const before = new Map(listRoutineExercises(routineId).map((e) => [e.id, e.position]));
    orderedIds.forEach((id, position) => {
      if (before.get(id) !== position) updateRow(workoutRoutineExercise, id, { position });
    });
    rename(routineId);
  });
}

export const routinesQuery = queryOptions({
  queryKey: ['routines'],
  queryFn: () => ({ routines: listRoutines(), nextId: getNextRoutineId() }),
  meta: { tables: ['workout_routine', 'workout_routine_exercise', 'workout_exercise', 'workout_session'] },
});
