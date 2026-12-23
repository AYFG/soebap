import type { schema } from '@/shared/db';

export type Goal = typeof schema.bodyGoal.$inferSelect;
export type GoalValues = Omit<Goal, 'id' | 'revision' | 'deleted' | 'uploadedRevision' | 'startDate'>;
export type Sex = NonNullable<Goal['sex']>;
export type Activity = NonNullable<Goal['activity']>;

export const KCAL_STEP = 50;
export const PROTEIN_STEP = 5;
export const MIN_KCAL: Record<Sex, number> = { MALE: 1500, FEMALE: 1200 };

const ACTIVITY_FACTOR: Record<Activity, number> = { LOW: 1.35, NORMAL: 1.45, HIGH: 1.6 };
const KCAL_PER_KG = 7700;
const PROTEIN_PER_KG = 1.8;

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

type BodyInput = Pick<GoalValues, 'sex' | 'heightCm' | 'birthYear' | 'activity' | 'targetWeightKg' | 'weeklyLossKg'>;
export type KcalInput = { [K in keyof BodyInput]: NonNullable<BodyInput[K]> } & {
  /** 체중 7일 평균 */
  weightKg: number;
  year: number;
};

/** 한 주에 바꿀 체중이 목표 체중으로 가는 쪽인지. 줄이면 양수, 늘리면 음수다. */
export const isTowardTarget = (weeklyLossKg: number, weightKg: number, targetWeightKg: number): boolean =>
  weeklyLossKg * (weightKg - targetWeightKg) > 0;

/** 하루 칼로리 제안. docs/product.md 의 '하루 칼로리' (Mifflin-St Jeor 식) */
export function suggestKcal(i: KcalInput): number {
  const basal = 10 * i.weightKg + 6.25 * i.heightCm - 5 * (i.year - i.birthYear) + (i.sex === 'MALE' ? 5 : -161);
  const deficit = isTowardTarget(i.weeklyLossKg, i.weightKg, i.targetWeightKg) ? (i.weeklyLossKg * KCAL_PER_KG) / 7 : 0;
  return Math.max(MIN_KCAL[i.sex], roundTo(basal * ACTIVITY_FACTOR[i.activity] - deficit, KCAL_STEP));
}

export const suggestProtein = (weightKg: number): number => roundTo(weightKg * PROTEIN_PER_KG, PROTEIN_STEP);

const FAST_GAIN_KG = 0.5;

/** 한 주에 체중의 1% 를 넘게 줄이거나 0.5kg 을 넘게 늘리려 하는지 */
export const isTooFast = (weeklyLossKg: number, weightKg: number, targetWeightKg: number): boolean =>
  isTowardTarget(weeklyLossKg, weightKg, targetWeightKg) && (weeklyLossKg > weightKg * 0.01 || weeklyLossKg < -FAST_GAIN_KG);
