import type { Equipment } from '@/entities/exercise/@x/workout-set';

export type SetValue = { weightKg: number; reps: number };

/** 한 종목을 한 지난 운동 하나. 본 세트가 하나 이상 있다. */
export type PastWorkout = {
  sessionId: string;
  date: string;
  bodyWeightAvgKg: number | null;
  sets: SetValue[];
  warmups: SetValue[];
};

type ExerciseWeights = { equipment: Equipment; barWeightKg: number | null; incrementKg: number };

const FIRST_WEIGHT_KG = 10;
const FIRST_WARMUP_REPS = 10;

/** 증량 단위의 배수로 반올림한다. */
export const roundToIncrement = (kg: number, incrementKg: number) => Math.round(kg / incrementKg) * incrementKg;

/** 처음 하는 종목의 무게. 비교할 기록이 없으므로 시작점일 뿐이다. */
function firstWeight(e: ExerciseWeights): number {
  if (e.equipment === 'BODYWEIGHT') return 0;
  return e.equipment === 'BARBELL' ? (e.barWeightKg ?? FIRST_WEIGHT_KG) : FIRST_WEIGHT_KG;
}

/** 본 세트의 무게. 오늘 바꾼 무게를 남은 세트에도 쓰고, 첫 세트는 지난 운동의 첫 무게로 채운다. */
export function prefillWeight(
  e: ExerciseWeights,
  history: readonly PastWorkout[],
  todaySets: readonly SetValue[],
): number {
  return todaySets.at(-1)?.weightKg ?? history[0]?.sets[0]?.weightKg ?? firstWeight(e);
}

/** 그 무게로 한 가장 최근 운동에서 같은 순서의 횟수. 그 무게로 한 기록이 없으면 목표의 최소 횟수. */
export function prefillReps(
  history: readonly PastWorkout[],
  weightKg: number,
  setIndex: number,
  minReps: number,
): number {
  for (const past of history) {
    const same = past.sets.filter((s) => s.weightKg === weightKg);
    if (same.length > 0) return (same[setIndex] ?? same.at(-1)!).reps;
  }
  return minReps;
}

/** 워밍업은 지난번과 같게 채우고, 지난번에 없던 세트는 본 세트 무게의 절반으로 둔다. */
export function prefillWarmup(
  e: ExerciseWeights,
  history: readonly PastWorkout[],
  index: number,
  workingWeightKg: number,
): SetValue {
  const past = history[0]?.warmups[index];
  if (past) return past;
  if (e.equipment === 'BODYWEIGHT') return { weightKg: Math.min(0, workingWeightKg), reps: FIRST_WARMUP_REPS };
  const half = roundToIncrement(workingWeightKg / 2, e.incrementKg);
  const lowest = e.equipment === 'BARBELL' ? (e.barWeightKg ?? 0) : 0;
  return { weightKg: Math.max(lowest, half), reps: FIRST_WARMUP_REPS };
}

/** 고르기 쉬운 가까운 값 8개. 최솟값보다 작은 자리는 위쪽 값으로 채운다. */
export function nearbyValues(current: number, step: number, min: number): number[] {
  const values: number[] = [];
  for (let i = -4; i < 0; i++) if (current + i * step >= min) values.push(current + i * step);
  for (let i = 1; values.length < 8; i++) values.push(current + i * step);
  return values;
}
