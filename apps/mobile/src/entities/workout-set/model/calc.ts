import type { BodyPart, Equipment } from '@/entities/exercise/@x/workout-set';

export type Lift = { equipment: Equipment; bodyPart: BodyPart };

export type CalcSet = Lift & {
  weightKg: number;
  reps: number;
  isWarmup: boolean;
  /** 운동한 날의 체중 7일 평균. 없으면 null */
  bodyWeightAvgKg: number | null;
};

const MAX_REPS_FOR_ONE_REP_MAX = 12;

/** 크런치와 레그레이즈처럼 더한 무게만 보는 맨몸 복근 종목 */
const isBodyweightAbs = (s: Lift) => s.equipment === 'BODYWEIGHT' && s.bodyPart === 'ABS';

/** 실제로 든 무게. 체중이 필요한데 없으면 null. 덤벨은 한 손 무게다. */
export function liftedWeight(s: Omit<CalcSet, 'reps' | 'isWarmup'>): number | null {
  if (s.equipment !== 'BODYWEIGHT' || isBodyweightAbs(s)) return s.weightKg;
  return s.bodyWeightAvgKg === null ? null : s.bodyWeightAvgKg + s.weightKg;
}

/** 추정 1RM(Epley). 계산하지 않는 세트는 null. */
export function estimatedOneRepMax(s: CalcSet): number | null {
  if (s.isWarmup || s.reps < 1 || s.reps > MAX_REPS_FOR_ONE_REP_MAX || isBodyweightAbs(s)) return null;
  const weight = liftedWeight(s);
  if (weight === null) return null;
  return s.reps === 1 ? weight : weight * (1 + s.reps / 30);
}

/** 그날의 추정 1RM: 가장 높은 값 */
export function bestOneRepMax(sets: readonly CalcSet[]): number | null {
  const values = sets.map(estimatedOneRepMax).filter((v) => v !== null);
  return values.length === 0 ? null : Math.max(...values);
}

/** 세트 하나의 볼륨. 체중을 몰라 계산할 수 없으면 null. */
export function setVolume(s: CalcSet): number | null {
  if (s.isWarmup) return 0;
  const weight = liftedWeight(s);
  if (weight === null) return null;
  return weight * s.reps * (s.equipment === 'DUMBBELL' ? 2 : 1);
}

export function totalVolume(sets: readonly CalcSet[]): number {
  return sets.reduce((sum, s) => sum + (setVolume(s) ?? 0), 0);
}
