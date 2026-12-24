import {
  blankNutrients,
  createMeal,
  createMealItem,
  findMeal,
  foodValues,
  getMealItem,
  listMealItems,
  NUTRIENTS,
  updateMeal,
  updateMealItem,
  wantEstimate,
  type Food,
  type MealItem,
  type MealSlot,
  type Nutrient,
} from '@/entities/meal';
import { transact } from '@/shared/db';

type Target = { date: string; slot: MealSlot; /** 먹은 시각. 모르면 null */ eatenAt: number | null };

type NewFood = Food & {
  source?: MealItem['source'];
  /** 뒤에서 추정해 채울 칸. 빼면 칼로리나 단백질을 모를 때 빈 칸을 모두 채운다. */
  toFill?: readonly Nutrient[];
};

/** 끼니에 음식을 더하고, 되돌리는 함수를 돌려준다. '안 먹음'이었으면 먹은 것으로 바꾼다. */
export const recordFoods = (target: Target, foods: readonly NewFood[]): (() => void) => addFoods(target, foods).undo;

/** recordFoods 와 같고, 더한 음식의 id 도 돌려준다. */
export function addFoods({ date, slot, eatenAt }: Target, foods: readonly NewFood[]): { itemIds: string[]; undo: () => void } {
  return transact(() => {
    const before = findMeal(date, slot);
    const mealId = before?.id ?? createMeal({ date, slot, status: 'EATEN', eatenAt });
    if (before?.status === 'SKIPPED') updateMeal(mealId, { status: 'EATEN', eatenAt });
    const itemIds = foods.map(({ toFill, ...f }) => {
      const id = createMealItem(mealId, f);
      wantEstimate(id, toFill ?? (f.kcal === null || f.proteinG === null ? blankNutrients(f) : []));
      return id;
    });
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

const isSame = (a: Food, b: Food) => a.name === b.name && a.amount === b.amount && NUTRIENTS.every((key) => a[key] === b[key]);

/** 고친 음식의 출처. 바꾼 것이 없으면 그대로 둔다. estimated 는 이번에 추정한 값을 넣었을 때의 출처 */
export function editedSource(before: Food & Pick<MealItem, 'source'>, food: Food, estimated: MealItem['source'] | null): MealItem['source'] {
  if (estimated !== null) return estimated;
  return isSame(food, before) || before.source !== 'AI' ? before.source : 'AI_EDITED';
}

/** 고치는 화면을 연 사이 뒤에서 채운 값은, 이름과 양이 그대로면 빈 칸으로 덮지 않는다. */
export function keepFilled(opened: Food, food: Food, now: Food | null): Food {
  if (!now || now.name !== food.name || now.amount !== food.amount) return food;
  const next = { ...food };
  for (const key of NUTRIENTS) if (opened[key] === null) next[key] ??= now[key];
  return next;
}

/** estimated 는 이번에 추정한 값을 넣었을 때의 출처 */
export function editFood(itemId: string, food: Food, estimated: MealItem['source'] | null = null): () => void {
  const before = getMealItem(itemId);
  if (!before) return () => {};
  if (estimated === null && isSame(food, before)) return () => {};
  const source = editedSource(before, food, estimated);
  updateMealItem(itemId, { ...food, source });
  return () => updateMealItem(itemId, { ...foodValues(before), source: before.source });
}

