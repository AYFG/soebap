import { currentExercise, type ActiveWorkout, type SessionExercise } from '@/entities/workout';
import { prefillReps, prefillWarmup, prefillWeight, type PastWorkout, type SetValue } from '@/entities/workout-set';
import { setKey, type Drafts } from '@/features/edit-set';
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
  /** 화면에서 바꿔 둔 값 */
  drafts: Drafts = {},
): PlannedSet {
  const { exercise, sets, warmups } = item;
  const index = sets.length;
  const key = setKey(item.id, false, index);
  const drafted = drafts[key] ?? {};
  const weightKg = drafted.weightKg ?? prefillWeight(exercise, history, sets);
  const warmupTotal = state.warmupCounts[item.id] ?? history[0]?.warmups.length ?? 0;

  if (sets.length === 0 && warmups.length < warmupTotal) {
    const warmupIndex = warmups.length;
    const warmupKey = setKey(item.id, true, warmupIndex);
    return {
      ...prefillWarmup(exercise, history, warmupIndex, weightKg),
      ...drafts[warmupKey],
      key: warmupKey,
      isWarmup: true,
      index: warmupIndex,
      total: warmupTotal,
    };
  }

  return {
    weightKg,
    reps: drafted.reps ?? prefillReps(history, weightKg, index, item.minReps, sets),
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
export function describeNext(active: ActiveWorkout, historyOf: (item: SessionExercise) => PastWorkout[], drafts: Drafts): string | null {
  const item = currentExercise(active.exercises);
  return item ? describeSet(item, planSet(active, item, historyOf(item), drafts)) : null;
}
