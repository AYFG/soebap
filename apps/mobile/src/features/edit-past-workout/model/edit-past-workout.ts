import { NEW_EXERCISE_TARGET } from '@/entities/routine';
import { addSessionExercise, listSessionExercises, updateSessionExercise, type SessionExercise, type WorkoutSession } from '@/entities/workout';
import { addSet, getExerciseHistory, prefillReps, prefillWarmup, prefillWeight, removeSet, updateSet, type WorkoutSet } from '@/entities/workout-set';
import { transact } from '@/shared/db';

type Added = { setId: string; undo: () => void };
type Past = Pick<WorkoutSession, 'id' | 'date'>;

/** 직전 세트와 같게, 없으면 그날보다 앞선 기록으로 채워 더한다. 한 시각은 모르므로 비운다. */
function insertSet({ id, date }: Past, item: SessionExercise, isWarmup: boolean): string {
  const { exercise, sets, warmups, minReps } = item;
  const last = (isWarmup ? warmups : sets).at(-1);
  const history = getExerciseHistory(exercise.id, id, date);
  const weightKg = prefillWeight(exercise, history, sets);
  const value =
    last ?? (isWarmup ? prefillWarmup(exercise, history, 0, sets[0]?.weightKg ?? weightKg) : { weightKg, reps: prefillReps(history, weightKg, 0, minReps) });
  return addSet({ sessionExerciseId: item.id, weightKg: value.weightKg, reps: value.reps, isWarmup, rpe: null }, null);
}

export function addPastSet(session: Past, item: SessionExercise, isWarmup: boolean): Added {
  const setId = insertSet(session, item, isWarmup);
  return { setId, undo: () => removeSet(setId) };
}

/** 고른 종목을 맨 뒤에 넣는다. 세트 없는 종목이 남지 않게 한 세트씩 채운다. */
export function addPastExercises(session: Past, exerciseIds: readonly string[]): Added {
  return transact(() => {
    let position = Math.max(-1, ...listSessionExercises(session.id).map((e) => e.position));
    const ids = exerciseIds.map((exerciseId) => addSessionExercise(session.id, { ...NEW_EXERCISE_TARGET, exerciseId }, ++position));
    const items = listSessionExercises(session.id).filter((e) => ids.includes(e.id));
    const setIds = items.map((item) => insertSet(session, item, false));
    return {
      setId: setIds[0]!,
      undo: () =>
        transact(() => {
          for (const item of listSessionExercises(session.id)) if (ids.includes(item.id)) setItemDeleted(item, true);
        }),
    };
  });
}

/** 잘못 고른 종목을 바꾼다. 적어 둔 세트는 숫자 그대로 새 종목의 것이 된다. */
export function swapPastExercise(item: SessionExercise, exerciseId: string): () => void {
  updateSessionExercise(item.id, { exerciseId });
  return () => updateSessionExercise(item.id, { exerciseId: item.exerciseId });
}

function setItemDeleted(item: SessionExercise, deleted: boolean): void {
  updateSessionExercise(item.id, { deleted });
  for (const set of [...item.warmups, ...item.sets]) updateSet(set.id, { deleted });
}

export function removePastExercise(item: SessionExercise): () => void {
  transact(() => setItemDeleted(item, true));
  return () => transact(() => setItemDeleted(item, false));
}

/** 그 종목의 마지막 세트면 종목도 함께 뺀다. */
export function removePastSet(item: SessionExercise, set: WorkoutSet): () => void {
  if (item.warmups.length + item.sets.length === 1) return removePastExercise(item);
  removeSet(set.id);
  return () => updateSet(set.id, { deleted: false });
}
