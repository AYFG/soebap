import { listRoutines } from '@/entities/routine';
import { createSession, deleteSession, listSessionExercises } from '@/entities/workout';
import { addSet, getExerciseHistory, prefillReps, prefillWeight } from '@/entities/workout-set';
import { transact } from '@/shared/db';

/** 빠뜨린 운동을 그날보다 앞선 기록의 무게와 횟수로 채워 추가한다. 시간과 RPE 는 비운다. */
export function addPastWorkout(routineId: string, date: string): () => void {
  const routine = listRoutines().find((r) => r.id === routineId);
  if (!routine) throw new Error('루틴이 없습니다');
  const id = transact(() => {
    const sessionId = createSession(
      { routineId, startedAt: null, date },
      routine.exercises.map(({ exerciseId, targetSets, minReps, maxReps }) => ({ exerciseId, targetSets, minReps, maxReps })),
    );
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
