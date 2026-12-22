import { queryOptions } from '@tanstack/react-query';
import { and, asc, desc, eq, lt, ne } from 'drizzle-orm';

import { getBodyWeightAverage } from '@/entities/body-weight/@x/workout-set';
import { db, insertRow, schema, updateRow } from '@/shared/db';

import type { PastWorkout } from '../model/prefill';

const { workoutSet, workoutSession, workoutSessionExercise } = schema;

export type WorkoutSet = typeof workoutSet.$inferSelect;
export type NewSet = Pick<WorkoutSet, 'sessionExerciseId' | 'weightKg' | 'reps' | 'isWarmup' | 'rpe'>;

export function listSets(sessionExerciseId: string): WorkoutSet[] {
  return db
    .select()
    .from(workoutSet)
    .where(and(eq(workoutSet.sessionExerciseId, sessionExerciseId), eq(workoutSet.deleted, false)))
    .orderBy(asc(workoutSet.setNumber))
    .all();
}

/** 세트 번호는 워밍업과 본 세트를 통틀어 완료한 순서다. */
export function addSet(set: NewSet, completedAt: number | null): string {
  const setNumber = (listSets(set.sessionExerciseId).at(-1)?.setNumber ?? 0) + 1;
  return insertRow(workoutSet, { ...set, setNumber, completedAt });
}

export function getSet(id: string): WorkoutSet | undefined {
  return db.select().from(workoutSet).where(eq(workoutSet.id, id)).get();
}

export function removeSet(id: string): void {
  updateRow(workoutSet, id, { deleted: true });
}

/** 지난 세트를 고친다. 고친 값은 볼륨, 1RM, 무게 제안이 다시 계산될 때 바로 쓰인다. */
export function updateSet(
  id: string,
  values: Partial<Pick<WorkoutSet, 'weightKg' | 'reps' | 'rpe' | 'deleted'>>,
): void {
  updateRow(workoutSet, id, values);
}

/** 한 종목의 지난 운동. 최근 것부터이고, 본 세트가 없는 날은 뺀다. before 를 주면 그 날짜보다 앞선 것만 본다. */
export function getExerciseHistory(exerciseId: string, exceptSessionId: string, before?: string): PastWorkout[] {
  const rows = db
    .select({ set: workoutSet, sessionId: workoutSession.id, date: workoutSession.date })
    .from(workoutSet)
    .innerJoin(workoutSessionExercise, eq(workoutSessionExercise.id, workoutSet.sessionExerciseId))
    .innerJoin(workoutSession, eq(workoutSession.id, workoutSessionExercise.sessionId))
    .where(
      and(
        eq(workoutSessionExercise.exerciseId, exerciseId),
        eq(workoutSet.deleted, false),
        eq(workoutSessionExercise.deleted, false),
        eq(workoutSession.deleted, false),
        ne(workoutSession.id, exceptSessionId),
        before ? lt(workoutSession.date, before) : undefined,
      ),
    )
    .orderBy(
      desc(workoutSession.date),
      desc(workoutSession.startedAt),
      desc(workoutSession.id),
      asc(workoutSessionExercise.position),
      asc(workoutSet.setNumber),
    )
    .all();

  const bySession = new Map<string, PastWorkout>();
  for (const { set, sessionId, date } of rows) {
    let past = bySession.get(sessionId);
    if (!past) {
      past = { sessionId, date, bodyWeightAvgKg: getBodyWeightAverage(date), sets: [], warmups: [] };
      bySession.set(sessionId, past);
    }
    (set.isWarmup ? past.warmups : past.sets).push({ weightKg: set.weightKg, reps: set.reps });
  }
  return [...bySession.values()].filter((p) => p.sets.length > 0);
}

export type DatedSet = Pick<WorkoutSet, 'weightKg' | 'reps' | 'isWarmup'> & { exerciseId: string; date: string };

/** 모든 본 세트를 날짜순으로. 성장 화면에서 쓴다. */
export function listWorkSets(exerciseId?: string): DatedSet[] {
  return db
    .select({
      exerciseId: workoutSessionExercise.exerciseId,
      date: workoutSession.date,
      weightKg: workoutSet.weightKg,
      reps: workoutSet.reps,
      isWarmup: workoutSet.isWarmup,
    })
    .from(workoutSet)
    .innerJoin(workoutSessionExercise, eq(workoutSessionExercise.id, workoutSet.sessionExerciseId))
    .innerJoin(workoutSession, eq(workoutSession.id, workoutSessionExercise.sessionId))
    .where(
      and(
        eq(workoutSet.deleted, false),
        eq(workoutSet.isWarmup, false),
        eq(workoutSessionExercise.deleted, false),
        eq(workoutSession.deleted, false),
        exerciseId ? eq(workoutSessionExercise.exerciseId, exerciseId) : undefined,
      ),
    )
    .orderBy(asc(workoutSession.date), asc(workoutSet.id))
    .all();
}

export const exerciseHistoryQuery = (exerciseId: string, exceptSessionId: string) =>
  queryOptions({
    queryKey: ['exercise-history', exerciseId, exceptSessionId],
    queryFn: () => getExerciseHistory(exerciseId, exceptSessionId),
    meta: { tables: ['workout_set', 'workout_session_exercise', 'workout_session', 'body_weight'] },
  });
