import { queryOptions } from '@tanstack/react-query';
import { and, asc, between, desc, eq, isNull, type SQL } from 'drizzle-orm';

import { getBodyWeightAverage } from '@/entities/body-weight/@x/workout';
import { listSets, setVolume } from '@/entities/workout-set/@x/workout';
import { db, insertRow, schema, transact, updateRow } from '@/shared/db';

import { isRemaining } from '../model/rules';
import type { ActiveWorkout, SessionExercise, Workout, WorkoutSession, WorkoutState } from '../model/types';

const { localWorkoutState, workoutExercise, workoutSession, workoutSessionExercise } = schema;

export type PlannedExercise = Pick<
  typeof workoutSessionExercise.$inferSelect,
  'exerciseId' | 'targetSets' | 'minReps' | 'maxReps'
>;

export function getSession(id: string): WorkoutSession | undefined {
  return db.select().from(workoutSession).where(eq(workoutSession.id, id)).get();
}

/** 진행 중인 것을 뺀 운동. 최근 것부터 */
function pastSessions(where?: SQL) {
  return db
    .select({ session: workoutSession })
    .from(workoutSession)
    .leftJoin(localWorkoutState, eq(localWorkoutState.sessionId, workoutSession.id))
    .where(and(eq(workoutSession.deleted, false), isNull(localWorkoutState.sessionId), where))
    .orderBy(desc(workoutSession.date), desc(workoutSession.startedAt), desc(workoutSession.id));
}

export const listPastSessions = (from: string, to: string): WorkoutSession[] =>
  pastSessions(between(workoutSession.date, from, to))
    .all()
    .map((r) => r.session);

/** 그날 끝낸 운동. 여러 번 했으면 마지막 것 */
export const getDaySessionId = (date: string): string | null =>
  pastSessions(eq(workoutSession.date, date)).limit(1).get()?.session.id ?? null;

export const getLastWorkoutDate = (): string | null => pastSessions().limit(1).get()?.session.date ?? null;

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

/** 운동을 만든다. startedAt 이 없으면 나중에 추가한 운동이라 진행 상태를 두지 않는다. */
export function createSession(
  input: { routineId: string | null; startedAt: number | null; date: string },
  exercises: readonly PlannedExercise[],
): string {
  return transact(() => {
    const sessionId = insertRow(workoutSession, input);
    exercises.forEach((e, position) => insertRow(workoutSessionExercise, { ...e, sessionId, position }));
    if (input.startedAt !== null) {
      db.insert(localWorkoutState).values({ sessionId, lastInputAt: input.startedAt }).run();
    }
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
  values: Partial<Pick<SessionExercise, 'exerciseId' | 'position' | 'status' | 'targetSets' | 'deleted'>>,
): void {
  updateRow(workoutSessionExercise, id, values);
}

/** 운동과 딸린 종목, 세트를 함께 지우고, 되돌리는 함수를 돌려준다. */
export function deleteSession(id: string): () => void {
  const exercises = listSessionExercises(id);
  const setDeleted = (deleted: boolean) =>
    transact(() => {
      updateRow(workoutSession, id, { deleted });
      for (const e of exercises) {
        updateRow(workoutSessionExercise, e.id, { deleted });
        for (const s of [...e.warmups, ...e.sets]) updateRow(schema.workoutSet, s.id, { deleted });
      }
    });
  setDeleted(true);
  return () => setDeleted(false);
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

export const WORKOUT_TABLES = ['workout_session', 'workout_session_exercise', 'workout_set', 'workout_exercise', 'body_weight'];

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
export function closeSession(workout: ActiveWorkout, endedAt: number | null, autoEnded = false): boolean {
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

/** 마지막 세트를 완료해 남은 종목이 없으면 그 세트의 종목. 이런 운동은 무엇을 더 할지 골라야 이어서 할 수 있다. */
export function finalSetOwner(exercises: readonly SessionExercise[]): SessionExercise | undefined {
  if (exercises.some(isRemaining)) return undefined;
  const last = lastCompletedSet(exercises);
  return exercises.find((e) => e.id === last?.sessionExerciseId && e.status === 'ACTIVE');
}

/** 지난 기록에서 이어서 할 수 있는지. 오늘 시작해 끝낸 운동만 되고, 나중에 추가한 운동은 시각이 없어 안 된다. */
export const canResume = ({ session, exercises }: Workout, today: string): boolean =>
  !session.deleted &&
  session.date === today &&
  session.startedAt !== null &&
  session.endedAt !== null &&
  exercises.some((e) => e.sets.length + e.warmups.length > 0);
