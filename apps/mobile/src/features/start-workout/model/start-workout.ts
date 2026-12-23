import { listRoutines, NEW_EXERCISE_TARGET } from '@/entities/routine';
import { createSession, getActiveWorkout } from '@/entities/workout';
import { localDate } from '@/shared/lib';

/** 루틴을 복사해 오늘의 운동을 만든다. 이미 하고 있는 운동이 있으면 그대로 둔다. */
export function startWorkout(routineId: string, now = Date.now()): string {
  const active = getActiveWorkout();
  if (active) return active.session.id;
  const routine = listRoutines().find((r) => r.id === routineId);
  if (!routine || routine.exercises.length === 0) throw new Error('종목이 있는 루틴만 시작할 수 있습니다');
  return createSession({ routineId, startedAt: now, date: localDate(now) }, routine.exercises.map(
    ({ exerciseId, targetSets, minReps, maxReps }) => ({ exerciseId, targetSets, minReps, maxReps }),
  ));
}

/** 루틴 없이 고른 종목으로 오늘의 운동을 만든다. 이미 하고 있는 운동이 있으면 그대로 둔다. */
export function startFreeWorkout(exerciseIds: readonly string[], now = Date.now()): string {
  const active = getActiveWorkout();
  if (active) return active.session.id;
  if (exerciseIds.length === 0) throw new Error('종목을 하나 이상 골라야 합니다');
  return createSession({ routineId: null, startedAt: now, date: localDate(now) }, exerciseIds.map((exerciseId) => ({ ...NEW_EXERCISE_TARGET, exerciseId })));
}
