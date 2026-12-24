import { queryOptions } from '@tanstack/react-query';
import { and, asc, desc, eq, lt, sql } from 'drizzle-orm';

import { db, insertRow, schema, transact, updateRow } from '@/shared/db';

import { foodValues, MEAL_SLOTS, type DayMeal, type Food, type Meal, type MealItem, type MealSlot, type SavedFood } from '../model/meal';

import { setEstimate, type FoodEstimate } from './estimates';

const { nutritionMeal, nutritionMealItem, nutritionSavedFood } = schema;
export const MEAL_TABLES = ['nutrition_meal', 'nutrition_meal_item'];

const listRows = (date: string): Meal[] =>
  db
    .select()
    .from(nutritionMeal)
    .where(and(eq(nutritionMeal.date, date), eq(nutritionMeal.deleted, false)))
    .orderBy(asc(nutritionMeal.id))
    .all();

export const listMealItems = (mealId: string): MealItem[] =>
  db
    .select()
    .from(nutritionMealItem)
    .where(and(eq(nutritionMealItem.mealId, mealId), eq(nutritionMealItem.deleted, false)))
    .orderBy(asc(nutritionMealItem.id))
    .all();

/** 하루의 네 끼니. 같은 끼니가 여러 줄이어도(전체 복원) 하나로 합쳐 보여준다. */
export function listDayMeals(date: string): DayMeal[] {
  const rows = listRows(date);
  return MEAL_SLOTS.map((slot) => {
    const own = rows.filter((r) => r.slot === slot);
    const status = own.some((r) => r.status === 'EATEN') ? 'EATEN' : own.length > 0 ? 'SKIPPED' : 'NONE';
    return { slot, status, items: own.flatMap((r) => listMealItems(r.id)) };
  });
}

/** 음식을 더할 끼니. 이미 먹었다고 적은 것이 있으면 그것을 고른다. */
export function findMeal(date: string, slot: MealSlot): Meal | null {
  const own = listRows(date).filter((r) => r.slot === slot);
  return own.find((r) => r.status === 'EATEN') ?? own[0] ?? null;
}

export const getMeal = (id: string): Meal | null => db.select().from(nutritionMeal).where(eq(nutritionMeal.id, id)).get() ?? null;

export const createMeal = (input: Pick<Meal, 'date' | 'slot' | 'status' | 'eatenAt'>): string => insertRow(nutritionMeal, input);

export function updateMeal(id: string, values: Partial<Pick<Meal, 'status' | 'eatenAt' | 'deleted'>>): void {
  updateRow(nutritionMeal, id, values);
}

export const createMealItem = (mealId: string, food: Food & Partial<Pick<MealItem, 'source'>>): string =>
  insertRow(nutritionMealItem, { source: 'MANUAL', ...food, mealId });

export function getMealItem(id: string): MealItem | null {
  return db.select().from(nutritionMealItem).where(eq(nutritionMealItem.id, id)).get() ?? null;
}

export function updateMealItem(id: string, values: Partial<Food & Pick<MealItem, 'deleted' | 'source' | 'mealId'>>): void {
  updateRow(nutritionMealItem, id, values);
}

type PastMeal = { date: string; items: MealItem[] };

/** 그날보다 앞서 가장 최근에 먹은 같은 끼니 */
export function findLastMeal(before: string, slot: MealSlot): PastMeal | null {
  const last = db
    .select({ date: nutritionMeal.date })
    .from(nutritionMeal)
    .innerJoin(nutritionMealItem, eq(nutritionMealItem.mealId, nutritionMeal.id))
    .where(and(eq(nutritionMeal.slot, slot), lt(nutritionMeal.date, before), eq(nutritionMeal.deleted, false), eq(nutritionMealItem.deleted, false)))
    .orderBy(desc(nutritionMeal.date))
    .limit(1)
    .get();
  if (!last) return null;
  return { date: last.date, items: listDayMeals(last.date).find((m) => m.slot === slot)!.items };
}

export const lastMealQuery = (before: string, slot: MealSlot) =>
  queryOptions({
    queryKey: ['meals', 'last', before, slot],
    queryFn: () => findLastMeal(before, slot),
    meta: { tables: MEAL_TABLES },
  });

export const dayMealsQuery = (date: string) =>
  queryOptions({
    queryKey: ['meals', date],
    queryFn: () => listDayMeals(date),
    meta: { tables: MEAL_TABLES },
  });

/** 자주 먹는 메뉴. 많이 기록한 이름부터 */
export function listSavedFoods(): SavedFood[] {
  const used = sql`(select count(*) from ${nutritionMealItem} i where i.name = ${nutritionSavedFood}.name and i.deleted = 0)`;
  return db
    .select()
    .from(nutritionSavedFood)
    .where(eq(nutritionSavedFood.deleted, false))
    .orderBy(sql`${used} desc`, asc(nutritionSavedFood.id))
    .all();
}

/**
 * 같은 이름이 있으면 그 메뉴의 양과 칼로리를 바꾼다.
 * @param estimate 추정한 값인 칸과 뒤에서 채울 칸. 메뉴에는 출처를 적는 칸이 없어 따로 적어 둔다.
 */
export function saveFood(food: Food, estimate: Partial<Omit<FoodEstimate, 'itemId'>> | null = null): void {
  const { name, ...values } = foodValues(food);
  transact(() => {
    const existing = listSavedFoods().find((f) => f.name === name);
    if (existing) updateRow(nutritionSavedFood, existing.id, values);
    setEstimate(existing?.id ?? insertRow(nutritionSavedFood, { name, ...values }), estimate);
  });
}

export const getSavedFood = (id: string): SavedFood | null => db.select().from(nutritionSavedFood).where(eq(nutritionSavedFood.id, id)).get() ?? null;

export const updateSavedFood = (id: string, values: Partial<Food>): void => updateRow(nutritionSavedFood, id, values);

/** 같은 양과 값으로 가장 최근에 기록한 음식 */
export function findSameItem(food: Food): MealItem | null {
  const { name, amount, kcal, proteinG, carbsG, fatG } = nutritionMealItem;
  const same = [eq(name, food.name), eq(amount, food.amount), sql`${kcal} is ${food.kcal}`, sql`${proteinG} is ${food.proteinG}`, sql`${carbsG} is ${food.carbsG}`, sql`${fatG} is ${food.fatG}`];
  return db.select().from(nutritionMealItem).where(and(eq(nutritionMealItem.deleted, false), ...same)).orderBy(desc(nutritionMealItem.id)).limit(1).get() ?? null;
}

export function setSavedFoodDeleted(id: string, deleted: boolean): void {
  updateRow(nutritionSavedFood, id, { deleted });
}

export const savedFoodsQuery = queryOptions({
  queryKey: ['saved-foods'],
  queryFn: () => listSavedFoods(),
  meta: { tables: ['nutrition_saved_food', 'nutrition_meal_item'] },
});
