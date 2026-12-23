import { createMeal, findMeal, getMeal, getMealItem, listMealItems, updateMeal, updateMealItem, type MealSlot } from '@/entities/meal';
import { findPhotoOf, updatePhoto } from '@/entities/meal-photo';
import { transact } from '@/shared/db';

type Place = { date: string; slot: MealSlot };

/**
 * 음식을 다른 끼니나 날짜로 옮기고, 되돌리는 함수를 돌려준다. 비게 된 끼니는 기록이 없는 것으로 돌아간다.
 * 사진에서 나온 음식이 그 끼니에 하나도 남지 않으면 사진도 따라간다.
 */
export function moveFood(itemId: string, { date, slot }: Place): () => void {
  return transact(() => {
    const item = getMealItem(itemId);
    const from = item && getMeal(item.mealId);
    if (!from || (from.date === date && from.slot === slot)) return () => {};
    const photo = findPhotoOf(itemId);

    // 날짜를 옮기면 먹은 시각은 알 수 없다.
    const eatenAt = from.date === date ? from.eatenAt : null;
    const before = findMeal(date, slot);
    const mealId = before?.id ?? createMeal({ date, slot, status: 'EATEN', eatenAt });
    if (before?.status === 'SKIPPED') updateMeal(mealId, { status: 'EATEN', eatenAt });
    updateMealItem(itemId, { mealId });
    const emptied = listMealItems(from.id).length === 0;
    if (emptied) updateMeal(from.id, { deleted: true });

    const left = photo?.itemIds?.some((id) => {
      const other = getMealItem(id);
      const meal = other && !other.deleted ? getMeal(other.mealId) : null;
      return meal?.date === photo.date && meal.slot === photo.slot;
    });
    const follows = photo !== null && !left;
    if (follows) updatePhoto(photo.id, { date, slot });

    return () =>
      transact(() => {
        if (emptied) updateMeal(from.id, { deleted: false });
        updateMealItem(itemId, { mealId: from.id });
        if (follows) updatePhoto(photo.id, { date: photo.date, slot: photo.slot });
        if (listMealItems(mealId).length > 0) return;
        if (before?.status === 'SKIPPED') updateMeal(mealId, { status: 'SKIPPED', eatenAt: null });
        else if (!before) updateMeal(mealId, { deleted: true });
      });
  });
}
