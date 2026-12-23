import { schema } from '@/shared/db';
import { formatVolume } from '@/shared/lib';

export type Meal = typeof schema.nutritionMeal.$inferSelect;
export type MealItem = typeof schema.nutritionMealItem.$inferSelect;
export type SavedFood = typeof schema.nutritionSavedFood.$inferSelect;
export type MealSlot = Meal['slot'];
export type Food = Pick<MealItem, 'name' | 'amount' | 'kcal' | 'proteinG'>;

/** 하루의 끼니 하나. 기록이 없으면 NONE */
export type DayMeal = { slot: MealSlot; status: Meal['status'] | 'NONE'; items: MealItem[] };

export const MEAL_SLOTS = schema.MEAL_SLOTS;
export const MEAL_SLOT_LABELS: Record<MealSlot, string> = { BREAKFAST: '아침', LUNCH: '점심', DINNER: '저녁', SNACK: '간식' };

/** 하루 기록이 완전한지 볼 때 세는 끼니. 간식은 세지 않는다. */
export const MAIN_SLOTS = ['BREAKFAST', 'LUNCH', 'DINNER'] as const satisfies readonly MealSlot[];

/** 시각에 맞는 끼니. 4–10시 아침, 11–14시 점심, 17–20시 저녁, 나머지는 간식 */
export function slotAt(ms: number): MealSlot {
  const hour = new Date(ms).getHours();
  if (hour >= 4 && hour < 11) return 'BREAKFAST';
  if (hour >= 11 && hour < 15) return 'LUNCH';
  if (hour >= 17 && hour < 21) return 'DINNER';
  return 'SNACK';
}

export type Nutrition = { kcal: number; proteinG: number; /** 칼로리를 적지 않은 음식 수 */ unknownKcal: number };

export function sumFoods(foods: readonly Pick<Food, 'kcal' | 'proteinG'>[]): Nutrition {
  return foods.reduce<Nutrition>(
    (sum, f) => ({
      kcal: sum.kcal + (f.kcal ?? 0),
      proteinG: sum.proteinG + (f.proteinG ?? 0),
      unknownKcal: sum.unknownKcal + (f.kcal === null ? 1 : 0),
    }),
    { kcal: 0, proteinG: 0, unknownKcal: 0 },
  );
}

/** 아직 기록이 없는 아침, 점심, 저녁. 확인하지 않은 사진이 있는 끼니도 기록이 없는 것으로 본다. */
export const missingSlots = (meals: readonly DayMeal[], pendingPhotoSlots: readonly (MealSlot | null)[]): MealSlot[] =>
  MAIN_SLOTS.filter((s) => meals.find((m) => m.slot === s)?.status === 'NONE' || pendingPhotoSlots.includes(s));

export const FOOD_AMOUNTS = ['0.5인분', '1인분', '1.5인분', '2인분'] as const;
export const amountLabel = (amount: string): string => (amount === '0.5인분' ? '반' : amount);

/** '1공기', '약 150g'처럼 적은 양은 그 양을 1인분으로 본다. */
const servings = (amount: string): number => {
  const m = /^(\d+(?:\.\d+)?)인분$/.exec(amount);
  return (m && Number(m[1])) || 1;
};

/** 양을 바꾸면 칼로리와 단백질도 같은 비율로 바꾼다. */
export function changeAmount<T extends Pick<Food, 'amount' | 'kcal' | 'proteinG'>>(food: T, amount: string): T {
  const ratio = servings(amount) / servings(food.amount);
  return {
    ...food,
    amount,
    kcal: food.kcal === null ? null : Math.round(food.kcal * ratio),
    proteinG: food.proteinG === null ? null : Math.round(food.proteinG * ratio * 10) / 10,
  };
}

const grams = (g: number) => `단백질 ${Math.round(g * 10) / 10}g`;

/** '1인분 · 450kcal · 단백질 20g' */
export const describeFood = (f: Food): string =>
  [amountLabel(f.amount), f.kcal === null ? null : `${f.kcal}kcal`, f.proteinG === null ? null : grams(f.proteinG)]
    .filter(Boolean)
    .join(' · ');

/** '김밥, 우유 · 600kcal' */
export function describeMeal(meal: DayMeal): string {
  if (meal.status === 'NONE') return '기록 없음';
  if (meal.status === 'SKIPPED') return '안 먹음';
  const { kcal } = sumFoods(meal.items);
  return meal.items.map((i) => i.name).join(', ') + (kcal > 0 ? ` · ${formatVolume(kcal)}kcal` : '');
}
