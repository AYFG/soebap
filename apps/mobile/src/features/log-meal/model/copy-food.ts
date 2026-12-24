import {
  estimatedNutrients,
  findSameItem,
  foodValues,
  getEstimate,
  sourceFrom,
  wantEstimate,
  type Food,
  type FoodEstimate,
  type MealItem,
  type Nutrient,
  type SavedFood,
} from '@/entities/meal';

/** 전에 적은 음식을 다시 적을 때, 추정한 값이라는 것도 함께 옮긴다. */
type Copy = Food & { source: MealItem['source']; estimated: Nutrient[]; guess: Pick<FoodEstimate, 'grams' | 'understoodAs'> | null; error: string | null };

const guessOf = (row: FoodEstimate | null) => row && { grams: row.grams, understoodAs: row.understoodAs };
/** 모르는 음식은 다시 물어도 같다. */
const errorOf = (row: FoodEstimate | null) => (row?.error === 'UNKNOWN_FOOD' ? row.error : null);

export function copyFood(item: MealItem): Copy {
  const row = getEstimate(item.id);
  return { ...foodValues(item), source: item.source, estimated: estimatedNutrients(item, row), guess: guessOf(row), error: errorOf(row) };
}

/** 자주 먹는 메뉴로 적을 음식. 메뉴에 빈 값이 있으면 다음에는 채워져 있도록 메뉴도 추정하게 한다. */
export function copySavedFood(saved: SavedFood): Copy {
  const row = getEstimate(saved.id);
  if (!row) {
    // 추정한 칸을 따로 적기 전에 만들었거나 옮겨 온 메뉴는, 같은 값으로 기록한 음식을 보고 안다.
    const same = saved.kcal === null && saved.proteinG === null ? null : findSameItem(saved);
    if (same) return copyFood(same);
  }
  if ((saved.kcal === null || saved.proteinG === null) && !errorOf(row)) wantEstimate(saved);
  const estimated = row?.estimated.filter((key) => saved[key] !== null) ?? [];
  return { ...foodValues(saved), source: sourceFrom(estimated) ?? 'MANUAL', estimated, guess: guessOf(row), error: errorOf(row) };
}
