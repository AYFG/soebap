import { listRoutines, NEW_EXERCISE_TARGET } from '@/entities/routine';
import { createSession, deleteSession, listSessionExercises, type PlannedExercise } from '@/entities/workout';
import { addSet, getExerciseHistory, prefillReps, prefillWeight } from '@/entities/workout-set';
import { transact } from '@/shared/db';

/** 빠뜨린 운동을 그날보다 앞선 기록의 무게와 횟수로 채워 추가한다. 시간과 RPE 는 비운다. */
export function addPastWorkout(routineId: string, date: string): () => void {
  const routine = listRoutines().find((r) => r.id === routineId);
  if (!routine) throw new Error('루틴이 없습니다');
  return add(
    routineId,
    routine.exercises.map(({ exerciseId, targetSets, minReps, maxReps }) => ({ exerciseId, targetSets, minReps, maxReps })),
    date,
  );
}

/** 빠뜨린 자유 운동을 고른 종목으로 추가한다. */
export const addPastFreeWorkout = (exerciseIds: readonly string[], date: string): (() => void) =>
  add(null, exerciseIds.map((exerciseId) => ({ ...NEW_EXERCISE_TARGET, exerciseId })), date);

function add(routineId: string | null, exercises: readonly PlannedExercise[], date: string): () => void {
  const id = transact(() => {
    const sessionId = createSession({ routineId, startedAt: null, date }, exercises);
    for (const item of listSessionExercises(sessionId)) {
      const history = getExerciseHistory(item.exerciseId, sessionId, date);
      const weightKg = prefillWeight(item.exercise, history, []);
      for (let i = 0; i < item.targetSets; i++) {
        const reps = prefillReps(history, weightKg, i, item.minReps);
        addSet({ sessionExerciseId: item.id, weightKg, reps, isWarmup: false, rpe: null }, null);
      }
    }
    return sessionId;
  });
  return () => void deleteSession(id);
}
