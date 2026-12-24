import { schema } from '@/shared/db';
import { formatVolume, localDate } from '@/shared/lib';

import { ESTIMATE_TEXTS } from '../config/estimate-texts';

export type Meal = typeof schema.nutritionMeal.$inferSelect;
export type MealItem = typeof schema.nutritionMealItem.$inferSelect;
export type SavedFood = typeof schema.nutritionSavedFood.$inferSelect;
export type MealSlot = Meal['slot'];
export const NUTRIENTS = ['kcal', 'proteinG', 'carbsG', 'fatG'] as const;
export type Nutrient = (typeof NUTRIENTS)[number];
type Nutrients = Pick<MealItem, Nutrient>;
export type Food = Pick<MealItem, 'name' | 'amount'> & Nutrients;

/** 추정한 칸으로 본 음식의 출처. 칼로리도 단백질도 추정하지 않았으면 null, 직접 적은 값이 섞였으면 고친 것으로 본다. */
export function sourceFrom(estimated: readonly Nutrient[]): Exclude<MealItem['source'], 'MANUAL'> | null {
  if (!estimated.includes('kcal') && !estimated.includes('proteinG')) return null;
  return estimated.length === NUTRIENTS.length ? 'AI' : 'AI_EDITED';
}

/** 음식의 값만. id 같은 다른 칸은 뺀다. */
export const foodValues = ({ name, amount, kcal, proteinG, carbsG, fatG }: Food): Food => ({ name, amount, kcal, proteinG, carbsG, fatG });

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

/** 지금 적는 음식을 먹은 시각. 지난 날이거나 지금 시각의 끼니가 아니면 언제 먹었는지 모르므로 null */
export const eatenAtFor = (date: string, slot: MealSlot, now = Date.now()): number | null => (date === localDate(now) && slot === slotAt(now) ? now : null);

/** 적힌 값만 더한 합계. 한 음식도 적지 않은 영양소는 0 이 아니라 null */
export function sumFoods(foods: readonly Nutrients[]): Nutrients {
  const sum: Nutrients = { kcal: null, proteinG: null, carbsG: null, fatG: null };
  for (const food of foods) {
    for (const key of NUTRIENTS) {
      const value = food[key];
      if (value !== null) sum[key] = round(key, (sum[key] ?? 0) + value);
    }
  }
  return sum;
}

/**
 * 합계가 실제보다 적을 수 있음을 알리는 말
 * @param wanted 아직 계산하고 있는 칸. 적지 않은 것으로 세지 않는다.
 */
export function unknownNotes<T extends Nutrients>(foods: readonly T[], wanted: (food: T) => readonly Nutrient[] = () => []): string[] {
  const isLeft = (food: T, key: Nutrient) => food[key] === null && !wanted(food).includes(key);
  const kcal = foods.filter((f) => isLeft(f, 'kcal')).length;
  const protein = foods.filter((f) => isLeft(f, 'proteinG')).length;
  const carbsFat = foods.filter((f) => isLeft(f, 'carbsG') || isLeft(f, 'fatG')).length;
  return [
    ...(kcal > 0 ? [`칼로리를 적지 않은 음식 ${kcal}개는 뺐습니다.`] : []),
    ...(protein > 0 ? [`단백질을 적지 않은 음식 ${protein}개는 그 값을 뺐습니다.`] : []),
    ...(carbsFat > 0 ? [`탄수화물이나 지방을 적지 않은 음식 ${carbsFat}개는 그 값을 뺐습니다.`] : []),
  ];
}

/** 칼로리는 정수, 나머지는 소수 첫째 자리까지 */
const round = (key: Nutrient, value: number): number => (key === 'kcal' ? Math.round(value) : Math.round(value * 10) / 10);

/** 아직 기록이 없는 아침, 점심, 저녁. 확인하지 않은 사진이 있는 끼니도 기록이 없는 것으로 본다. */
export const missingSlots = (meals: readonly DayMeal[], pendingPhotoSlots: readonly (MealSlot | null)[]): MealSlot[] =>
  MAIN_SLOTS.filter((s) => meals.find((m) => m.slot === s)?.status === 'NONE' || pendingPhotoSlots.includes(s));

export const FOOD_AMOUNTS = ['0.5인분', '1인분', '1.5인분', '2인분'] as const;
export const amountLabel = (amount: string): string => (amount === '0.5인분' ? '반' : amount);

/** '1공기', '약 150g'처럼 적은 양은 그 양을 1인분으로 본다. */
export const servings = (amount: string): number => {
  const m = /^(\d+(?:\.\d+)?)인분$/.exec(amount);
  return (m && Number(m[1])) || 1;
};

/** 양을 바꾸면 칼로리와 영양소도 같은 비율로 바꾼다. */
export function changeAmount<T extends Pick<Food, 'amount'> & Nutrients>(food: T, amount: string): T {
  const ratio = servings(amount) / servings(food.amount);
  const scale = (key: Nutrient) => (food[key] === null ? null : round(key, food[key] * ratio));
  return { ...food, amount, kcal: scale('kcal'), proteinG: scale('proteinG'), carbsG: scale('carbsG'), fatG: scale('fatG') };
}

/** '450kcal · 단백질 20g · 탄수화물 60g · 지방 9g'. 모르는 값은 뺀다. */
export const describeNutrition = ({ kcal, proteinG, carbsG, fatG }: Nutrients): string =>
  [
    kcal === null ? null : `${formatVolume(kcal)}kcal`,
    proteinG === null ? null : `단백질 ${proteinG}g`,
    carbsG === null ? null : `탄수화물 ${carbsG}g`,
    fatG === null ? null : `지방 ${fatG}g`,
  ]
    .filter(Boolean)
    .join(' · ');

/** '1인분 · 450kcal · 단백질 20g' */
export const describeFood = (f: Food): string => [amountLabel(f.amount), describeNutrition(f)].filter(Boolean).join(' · ');

/** '김밥, 우유 · 600kcal' */
export function describeMeal(meal: DayMeal): string {
  if (meal.status === 'NONE') return '기록 없음';
  if (meal.status === 'SKIPPED') return '안 먹음';
  const { kcal } = sumFoods(meal.items);
  const estimated = meal.items.some((i) => i.source === 'AI' && i.kcal !== null);
  return meal.items.map((i) => i.name).join(', ') + (kcal ? ` · ${formatVolume(kcal)}kcal${estimated ? ` (${ESTIMATE_TEXTS.mark})` : ''}` : '');
}
