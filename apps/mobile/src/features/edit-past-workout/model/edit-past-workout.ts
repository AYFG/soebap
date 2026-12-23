import { getExercise, type Exercise } from '@/entities/exercise';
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

/**
 * 그 종목으로 바꾸기 전에 무게를 다시 적어야 하는 세트. 음수 무게는 맨몸 종목에서만 뜻이 있다.
 * 종목을 고르는 동안 되돌리기로 세트가 바뀔 수 있어 저장된 값을 다시 읽는다.
 */
export function setsToReweigh(item: SessionExercise, exercise: Pick<Exercise, 'equipment'>): WorkoutSet[] {
  const saved = listSessionExercises(item.sessionId).find((e) => e.id === item.id);
  return !saved || exercise.equipment === 'BODYWEIGHT' ? [] : [...saved.warmups, ...saved.sets].filter((s) => s.weightKg < 0);
}

/**
 * 잘못 고른 종목을 바꾼다. 적어 둔 세트는 숫자 그대로 새 종목의 것이 된다.
 * @param weights 다시 적은 무게. setsToReweigh 의 세트마다 있어야 한다
 */
export function swapPastExercise(item: SessionExercise, exerciseId: string, weights: Record<string, number> = {}): () => void {
  return transact(() => {
    const sets = setsToReweigh(item, getExercise(exerciseId));
    if (sets.some((s) => !(weights[s.id]! >= 0))) throw new Error('무게를 다시 적어야 바꿀 수 있습니다');
    const save = (id: string, weightOf: (set: WorkoutSet) => number) => {
      updateSessionExercise(item.id, { exerciseId: id });
      for (const set of sets) updateSet(set.id, { weightKg: weightOf(set) });
    };
    save(exerciseId, (set) => weights[set.id]!);
    return () => transact(() => save(item.exerciseId, (set) => set.weightKg));
  });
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
