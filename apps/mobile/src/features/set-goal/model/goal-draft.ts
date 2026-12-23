import { MIN_KCAL, suggestKcal, suggestProtein, type Goal, type GoalValues } from '@/entities/goal';

/** 아직 정하지 않은 몸 정보는 null. kcal 과 proteinG 가 null 이면 제안을 그대로 따른다. */
export type GoalDraft = { [K in keyof GoalValues]: GoalValues[K] | null };

export type Direction = 'LOSS' | 'KEEP' | 'GAIN';

/** 줄이면 양수, 유지는 0, 늘리면 음수로 저장한다. */
export const directionOf = (weeklyLossKg: number | null): Direction | null =>
  weeklyLossKg === null ? null : weeklyLossKg > 0 ? 'LOSS' : weeklyLossKg < 0 ? 'GAIN' : 'KEEP';

/** 방향을 고르면 처음에 채우는 속도 */
export const DEFAULT_WEEKLY_LOSS: Record<Direction, number> = { LOSS: 0.5, KEEP: 0, GAIN: -0.25 };

/** 화면에는 늘 양수로 고르고, 늘리는 목표면 음수로 바꿔 저장한다. */
export const withPace = (draft: GoalDraft, kgPerWeek: number): GoalDraft => ({
  ...draft,
  weeklyLossKg: directionOf(draft.weeklyLossKg) === 'GAIN' ? -kgPerWeek : kgPerWeek,
});

export type Suggestion = { kcal: number | null; proteinG: number | null };

export function suggest(d: GoalDraft, weightKg: number | null, year: number): Suggestion {
  if (weightKg === null) return { kcal: null, proteinG: null };
  const { sex, heightCm, birthYear, activity, targetWeightKg, weeklyLossKg } = d;
  const ready =
    sex !== null && heightCm !== null && birthYear !== null && activity !== null && targetWeightKg !== null && weeklyLossKg !== null;
  return {
    kcal: ready ? suggestKcal({ sex, heightCm, birthYear, activity, targetWeightKg, weeklyLossKg, weightKg, year }) : null,
    proteinG: suggestProtein(weightKg),
  };
}

/** 저장한 목표에서 시작한다. 제안과 같은 값은 체중이나 목표를 바꾸면 따라 바뀌게 둔다. */
export function draftFrom(goal: Goal | null, weightKg: number | null, year: number): GoalDraft {
  if (!goal) {
    return {
      targetWeightKg: weightKg === null ? null : Math.round(weightKg),
      weeklyLossKg: DEFAULT_WEEKLY_LOSS.LOSS,
      kcal: null,
      proteinG: null,
      sex: null,
      heightCm: null,
      birthYear: null,
      activity: 'NORMAL',
    };
  }
  const { targetWeightKg, weeklyLossKg, kcal, proteinG, sex, heightCm, birthYear, activity } = goal;
  const draft: GoalDraft = { targetWeightKg, weeklyLossKg, kcal, proteinG, sex, heightCm, birthYear, activity };
  const s = suggest(draft, weightKg, year);
  return { ...draft, kcal: kcal === s.kcal ? null : kcal, proteinG: proteinG === s.proteinG ? null : proteinG };
}

/** 저장할 수 있는 목표. 빠진 값이 있으면 null */
export function completeGoal(d: GoalDraft, s: Suggestion): GoalValues | null {
  const { targetWeightKg, weeklyLossKg, sex, heightCm, birthYear, activity } = d;
  const kcal = d.kcal ?? s.kcal;
  const proteinG = d.proteinG ?? s.proteinG;
  if (
    targetWeightKg === null || weeklyLossKg === null || sex === null || heightCm === null ||
    birthYear === null || activity === null || kcal === null || proteinG === null
  ) {
    return null;
  }
  return { targetWeightKg, weeklyLossKg, sex, heightCm, birthYear, activity, proteinG, kcal: Math.max(MIN_KCAL[sex], kcal) };
}
