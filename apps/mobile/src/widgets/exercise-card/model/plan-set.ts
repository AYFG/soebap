import { currentExercise, type ActiveWorkout, type SessionExercise } from '@/entities/workout';
import { prefillReps, prefillWarmup, prefillWeight, type PastWorkout, type SetValue } from '@/entities/workout-set';
import { setKey } from '@/features/edit-set';
import { formatWeight } from '@/shared/lib';

export type PlannedSet = SetValue & {
  key: string;
  isWarmup: boolean;
  /** 0 부터 */
  index: number;
  total: number;
};

/** 이 종목에서 다음에 할 세트와 미리 채울 값. 워밍업은 첫 본 세트 앞에만 둔다. */
export function planSet(
  { state }: Pick<ActiveWorkout, 'state'>,
  item: SessionExercise,
  history: readonly PastWorkout[],
  draft: { key: string | null; values: Partial<SetValue> } = { key: null, values: {} },
): PlannedSet {
  const { exercise, sets, warmups } = item;
  const weightKg = prefillWeight(exercise, history, sets);
  const warmupTotal = state.warmupCounts[item.id] ?? history[0]?.warmups.length ?? 0;

  if (sets.length === 0 && warmups.length < warmupTotal) {
    const index = warmups.length;
    const key = setKey(item.id, true, index);
    const drafted = draft.key === key ? draft.values : {};
    return { ...prefillWarmup(exercise, history, index, weightKg), ...drafted, key, isWarmup: true, index, total: warmupTotal };
  }

  const index = sets.length;
  const key = setKey(item.id, false, index);
  const drafted = draft.key === key ? draft.values : {};
  const weight = drafted.weightKg ?? weightKg;
  return {
    weightKg: weight,
    reps: drafted.reps ?? prefillReps(history, weight, index, item.minReps),
    key,
    isWarmup: false,
    index,
    total: item.targetSets,
  };
}

export function describeSet(item: SessionExercise, plan: PlannedSet): string {
  const weight = formatWeight(plan.weightKg, item.exercise.equipment === 'BODYWEIGHT');
  return `${item.exercise.name} · ${weight}kg × ${plan.reps}`;
}

/** 휴식 뒤에 할 세트. 알림에도 같은 말을 쓴다. */
export function describeNext(active: ActiveWorkout, historyOf: (item: SessionExercise) => PastWorkout[]): string | null {
  const item = currentExercise(active.exercises);
  return item ? describeSet(item, planSet(active, item, historyOf(item))) : null;
}
