import type { SyncType } from './convert';

/** 숫자는 값의 범위, 글자는 글자 수의 범위 */
export type Limits = Record<string, readonly [min: number, max: number]>;

const KG = 999.99;
const GRAMS = [0, 999.9] as const;
const NAME = [1, 100] as const;
const POSITION = [0, 2_147_483_647] as const;
const TARGET = { position: POSITION, targetSets: [1, 100], minReps: [1, 1000], maxReps: [1, 1000] } as const;
const FOOD = { name: NAME, amount: [1, 50], kcal: [0, 20_000], proteinG: GRAMS, carbsG: GRAMS, fatG: GRAMS } as const;

/** docs/sync.md 의 type 별 data 에 적힌 범위. 서버의 계약과 같은지 테스트가 확인한다. */
export const LIMITS: Record<SyncType, Limits> = {
  workout_exercise: { name: NAME, barWeightKg: [0, KG], restSeconds: [0, 3600], incrementKg: [0.01, KG] },
  workout_routine: { name: NAME, position: POSITION },
  workout_routine_exercise: TARGET,
  workout_session: {},
  workout_session_exercise: TARGET,
  workout_set: { setNumber: [1, 1000], weightKg: [-KG, KG], reps: [0, 1000], rpe: [7, 10] },
  workout_cardio: { durationSeconds: [1, 86_400], distanceMeters: [0, 1_000_000], speedLevel: [0, 999.9], incline: [0, 999.9], resistance: [0, 999.9] },
  nutrition_meal: { note: [0, 1000] },
  nutrition_meal_item: FOOD,
  nutrition_saved_food: FOOD,
  body_weight: { weightKg: [1, KG] },
  body_goal: {
    kcal: [0, 20_000], targetWeightKg: [1, KG], weeklyLossKg: [-99.99, 99.99], proteinG: [0, 1000], heightCm: [1, 299.9], birthYear: [1900, 2100],
  },
};
