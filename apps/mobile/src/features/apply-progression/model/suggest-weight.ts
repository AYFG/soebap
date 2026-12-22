import { liftedWeight, roundToIncrement, type Lift, type PastWorkout, type SetValue } from '@/entities/workout-set';

export type Suggestion = { kind: 'RAISE' | 'LOWER'; weightKg: number } | { kind: 'KEEP' };

type Input = {
  exercise: Lift & { incrementKg: number };
  minReps: number;
  maxReps: number;
  /** 지금 하려는 무게 */
  weightKg: number;
  /** 최근 것부터 */
  history: readonly PastWorkout[];
  bodyWeightAvgKg: number | null;
};

const LOWER_RATIO = 0.9;

const reached = (sets: readonly SetValue[], reps: number) => sets.every((s) => s.reps >= reps);

/** 약 10% 낮춘 무게. 증량 단위에 맞추고, 더 낮출 수 없으면 null. */
function lowered({ exercise, weightKg, bodyWeightAvgKg }: Input): number | null {
  const lifted = liftedWeight({ ...exercise, weightKg, bodyWeightAvgKg });
  if (lifted === null) return null;
  const onBody = lifted - weightKg;
  const rounded = roundToIncrement(lifted * LOWER_RATIO - onBody, exercise.incrementKg);
  const next = rounded < weightKg ? rounded : weightKg - exercise.incrementKg;
  return onBody + next > 0 ? next : null;
}

/**
 * 같은 무게로 한 지난 기록끼리만 비교한다(ADR 0009).
 * 하루에 무게를 섞어 했으면 그 무게로 한 본 세트만 그날의 결과로 본다.
 */
export function suggestWeight(input: Input): Suggestion | null {
  const { exercise, minReps, maxReps, weightKg, history } = input;

  const results = history
    .map((past) => past.sets.filter((s) => s.weightKg === weightKg))
    .filter((sets) => sets.length > 0);
  const [last, beforeLast] = results;
  if (!last) return null;

  // 무게별로 최소 횟수를 채운 적이 있는 가장 무거운 무게
  let heaviestReached = -Infinity;
  for (const past of history) {
    for (const weight of new Set(past.sets.map((s) => s.weightKg))) {
      const sets = past.sets.filter((s) => s.weightKg === weight);
      if (weight > heaviestReached && reached(sets, minReps)) heaviestReached = weight;
    }
  }

  if (reached(last, maxReps)) {
    // 가볍게 한 날: 더 무거운 무게를 이미 해냈으면 올리라고 하지 않는다.
    return heaviestReached > weightKg ? null : { kind: 'RAISE', weightKg: weightKg + exercise.incrementKg };
  }
  if (reached(last, minReps)) return null;

  // 무겁게 한 날: 해낸 무게에서 한 단계 올린 것보다 무거우면 실패로 보지 않는다.
  if (weightKg > heaviestReached + exercise.incrementKg) return null;

  if (!beforeLast || reached(beforeLast, minReps)) return { kind: 'KEEP' };
  const next = lowered(input);
  return next === null ? { kind: 'KEEP' } : { kind: 'LOWER', weightKg: next };
}
