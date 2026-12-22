import { queryOptions } from '@tanstack/react-query';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';

import { getBodyWeightAverage } from '@/entities/body-weight/@x/workout';
import { listSets, setVolume } from '@/entities/workout-set/@x/workout';
import { db, insertRow, schema, transact, updateRow } from '@/shared/db';

import type { ActiveWorkout, SessionExercise, Workout, WorkoutSession, WorkoutState } from '../model/types';

const { localWorkoutState, workoutExercise, workoutSession, workoutSessionExercise } = schema;

export type PlannedExercise = Pick<
  typeof workoutSessionExercise.$inferSelect,
  'exerciseId' | 'targetSets' | 'minReps' | 'maxReps'
>;

export function getSession(id: string): WorkoutSession | undefined {
  return db.select().from(workoutSession).where(eq(workoutSession.id, id)).get();
}

/** 그날 끝낸 운동. 여러 번 했으면 마지막 것 */
export function getDaySessionId(date: string): string | null {
  const row = db
    .select({ id: workoutSession.id })
    .from(workoutSession)
    .leftJoin(localWorkoutState, eq(localWorkoutState.sessionId, workoutSession.id))
    .where(and(eq(workoutSession.date, date), eq(workoutSession.deleted, false), isNull(localWorkoutState.sessionId)))
    .orderBy(desc(workoutSession.startedAt), desc(workoutSession.id))
    .limit(1)
    .get();
  return row?.id ?? null;
}

export function listSessionExercises(sessionId: string): SessionExercise[] {
  return db
    .select()
    .from(workoutSessionExercise)
    .innerJoin(workoutExercise, eq(workoutExercise.id, workoutSessionExercise.exerciseId))
    .where(and(eq(workoutSessionExercise.sessionId, sessionId), eq(workoutSessionExercise.deleted, false)))
    .orderBy(asc(workoutSessionExercise.position), asc(workoutSessionExercise.id))
    .all()
    .map((r) => {
      const all = listSets(r.workout_session_exercise.id);
      return {
        ...r.workout_session_exercise,
        exercise: r.workout_exercise,
        sets: all.filter((s) => !s.isWarmup),
        warmups: all.filter((s) => s.isWarmup),
      };
    });
}

export function getWorkout(id: string): Workout | null {
  const session = getSession(id);
  return session ? { session, exercises: listSessionExercises(id) } : null;
}

export function getActiveWorkout(): ActiveWorkout | null {
  const row = db
    .select()
    .from(localWorkoutState)
    .innerJoin(workoutSession, eq(workoutSession.id, localWorkoutState.sessionId))
    .where(and(eq(workoutSession.deleted, false), isNull(workoutSession.endedAt)))
    .get();
  if (!row) return null;
  return {
    session: row.workout_session,
    state: row.local_workout_state,
    exercises: listSessionExercises(row.workout_session.id),
  };
}

export function createSession(
  input: { routineId: string; startedAt: number; date: string },
  exercises: readonly PlannedExercise[],
): string {
  return transact(() => {
    const sessionId = insertRow(workoutSession, input);
    exercises.forEach((e, position) => insertRow(workoutSessionExercise, { ...e, sessionId, position }));
    db.insert(localWorkoutState).values({ sessionId, lastInputAt: input.startedAt }).run();
    return sessionId;
  });
}

export function addSessionExercise(sessionId: string, exercise: PlannedExercise, position: number): string {
  return insertRow(workoutSessionExercise, { ...exercise, sessionId, position });
}

export function updateSession(
  id: string,
  values: Partial<Pick<WorkoutSession, 'endedAt' | 'autoEnded' | 'deleted'>>,
): void {
  updateRow(workoutSession, id, values);
}

export function updateSessionExercise(
  id: string,
  values: Partial<Pick<SessionExercise, 'position' | 'status' | 'deleted'>>,
): void {
  updateRow(workoutSessionExercise, id, values);
}

/** 진행 상태를 고친다. 사용자가 입력한 것이므로 마지막 입력 시각도 함께 바꾼다. */
export function touchState(
  sessionId: string,
  now = Date.now(),
  values: Partial<Omit<WorkoutState, 'sessionId' | 'lastInputAt'>> = {},
): void {
  db.update(localWorkoutState)
    .set({ ...values, lastInputAt: now })
    .where(eq(localWorkoutState.sessionId, sessionId))
    .run();
}

export const REST_CLEARED = { restStartedAt: null, restEndsAt: null, restSetId: null } as const;

export type WorkoutSummary = {
  session: WorkoutSession;
  durationSeconds: number | null;
  setCount: number;
  volumeKg: number;
  /** 체중 기록이 없어 볼륨에 넣지 못한 세트가 있는지 */
  volumeIncomplete: boolean;
};

export function getSummary(id: string): WorkoutSummary | null {
  const workout = getWorkout(id);
  if (!workout) return null;
  const { session, exercises } = workout;
  const bodyWeightAvgKg = getBodyWeightAverage(session.date);
  const volumes = exercises.flatMap((e) =>
    e.sets.map((s) =>
      setVolume({ ...s, equipment: e.exercise.equipment, bodyPart: e.exercise.bodyPart, bodyWeightAvgKg }),
    ),
  );
  return {
    session,
    durationSeconds:
      session.startedAt !== null && session.endedAt !== null ? (session.endedAt - session.startedAt) / 1000 : null,
    setCount: volumes.length,
    volumeKg: volumes.reduce<number>((sum, v) => sum + (v ?? 0), 0),
    volumeIncomplete: volumes.includes(null),
  };
}

const WORKOUT_TABLES = ['workout_session', 'workout_session_exercise', 'workout_set', 'workout_exercise', 'body_weight'];

export const activeWorkoutQuery = queryOptions({
  queryKey: ['active-workout'],
  queryFn: () => getActiveWorkout(),
  meta: { tables: [...WORKOUT_TABLES, 'local_workout_state'] },
});

export const workoutSummaryQuery = (id: string) =>
  queryOptions({
    queryKey: ['workout-summary', id],
    queryFn: () => getSummary(id),
    meta: { tables: WORKOUT_TABLES },
  });

/** 운동을 끝낸다. 한 세트도 하지 않았으면 기록으로 남기지 않는다. 남겼으면 true. */
export function closeSession(workout: ActiveWorkout, endedAt: number, autoEnded = false): boolean {
  const { id } = workout.session;
  const kept = workout.exercises.some((e) => e.sets.length + e.warmups.length > 0);
  transact(() => {
    updateRow(workoutSession, id, kept ? { endedAt, autoEnded } : { deleted: true });
    if (!kept) for (const e of workout.exercises) updateRow(workoutSessionExercise, e.id, { deleted: true });
    db.delete(localWorkoutState).where(eq(localWorkoutState.sessionId, id)).run();
  });
  return kept;
}

/**
 * 끝낸 운동을 다시 이어서 한다. 다른 운동을 하고 있으면 아무것도 하지 않고 false.
 * 남기지 않고 지운 운동이면 그때 함께 지운 종목도 되살린다.
 */
export function reopenSession(id: string, now: number, deletedExerciseIds: readonly string[] = []): boolean {
  if (getActiveWorkout()) return false;
  transact(() => {
    updateRow(workoutSession, id, { endedAt: null, autoEnded: false, deleted: false });
    for (const exerciseId of deletedExerciseIds) updateRow(workoutSessionExercise, exerciseId, { deleted: false });
    db.insert(localWorkoutState).values({ sessionId: id, ordered: true, lastInputAt: now }).run();
  });
  return true;
}

export function lastCompletedSet(exercises: readonly SessionExercise[]) {
  return exercises
    .flatMap((e) => [...e.warmups, ...e.sets])
    .sort((a, b) => (a.completedAt ?? 0) - (b.completedAt ?? 0))
    .at(-1);
}
