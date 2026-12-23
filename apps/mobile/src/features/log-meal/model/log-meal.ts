import {
  createMeal,
  createMealItem,
  findMeal,
  foodValues,
  getMealItem,
  listMealItems,
  NUTRIENTS,
  updateMeal,
  updateMealItem,
  type Food,
  type MealItem,
  type MealSlot,
} from '@/entities/meal';
import { transact } from '@/shared/db';

type Target = { date: string; slot: MealSlot; /** 먹은 시각. 모르면 null */ eatenAt: number | null };

type NewFood = Food & { source?: MealItem['source'] };

/** 끼니에 음식을 더하고, 되돌리는 함수를 돌려준다. '안 먹음'이었으면 먹은 것으로 바꾼다. */
export const recordFoods = (target: Target, foods: readonly NewFood[]): (() => void) => addFoods(target, foods).undo;

/** recordFoods 와 같고, 더한 음식의 id 도 돌려준다. */
export function addFoods({ date, slot, eatenAt }: Target, foods: readonly NewFood[]): { itemIds: string[]; undo: () => void } {
  return transact(() => {
    const before = findMeal(date, slot);
    const mealId = before?.id ?? createMeal({ date, slot, status: 'EATEN', eatenAt });
    if (before?.status === 'SKIPPED') updateMeal(mealId, { status: 'EATEN', eatenAt });
    const itemIds = foods.map((f) => createMealItem(mealId, f));
    const undo = () =>
      transact(() => {
        for (const id of itemIds) updateMealItem(id, { deleted: true });
        if (listMealItems(mealId).length > 0) return;
        updateMeal(mealId, before?.status === 'SKIPPED' ? { status: 'SKIPPED', eatenAt: null } : { deleted: true });
      });
    return { itemIds, undo };
  });
}

/** 음식을 지운다. 마지막 음식이면 끼니도 기록이 없는 것으로 돌아간다. */
export function removeFood(itemId: string): () => void {
  const item = getMealItem(itemId);
  if (!item) return () => {};
  return transact(() => {
    updateMealItem(itemId, { deleted: true });
    const emptied = listMealItems(item.mealId).length === 0;
    if (emptied) updateMeal(item.mealId, { deleted: true });
    return () =>
      transact(() => {
        if (emptied) updateMeal(item.mealId, { deleted: false });
        updateMealItem(itemId, { deleted: false });
      });
  });
}

/** estimated 는 이번에 추정한 값을 넣었을 때의 출처 */
export function editFood(itemId: string, food: Food, estimated: MealItem['source'] | null = null): () => void {
  const before = getMealItem(itemId);
  if (!before) return () => {};
  const { source } = before;
  // 바꾼 것이 없으면 출처도 그대로 둔다.
  if (estimated === null && NUTRIENTS.every((key) => food[key] === before[key]) && food.name === before.name && food.amount === before.amount) return () => {};
  updateMealItem(itemId, { ...food, source: estimated ?? (source === 'AI' ? 'AI_EDITED' : source) });
  return () => updateMealItem(itemId, { ...foodValues(before), source });
}

