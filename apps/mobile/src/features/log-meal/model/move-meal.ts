import { findMeal, listDayMeals, updateMeal, type MealSlot } from '@/entities/meal';
import { listSavedPhotos, updatePhoto } from '@/entities/meal-photo';
import { transact } from '@/shared/db';

import { removeFood } from './log-meal';
import { moveFood } from './move-food';

type Place = { date: string; slot: MealSlot };

/**
 * 끼니의 음식과 사진을 모두 다른 끼니나 날짜로 옮기고, 되돌리는 함수를 돌려준다. 음식의 값은 그대로다.
 * 옮긴 곳에 이미 음식이 있으면 거기에 더한다.
 * @param eatenAt 먹은 시각. 모르면 null, 빼면 옮긴 곳의 시각을 그대로 둔다
 */
export function moveMeal(from: Place, to: Place, eatenAt?: number | null): () => void {
  return transact(() => {
    const undos: (() => void)[] = [];
    if (from.date !== to.date || from.slot !== to.slot) {
      const items = listDayMeals(from.date).find((m) => m.slot === from.slot)!.items;
      for (const item of items) undos.unshift(moveFood(item.id, to));
      // 음식과 이어지지 않은 사진도 따라간다.
      for (const photo of listSavedPhotos(from.date).filter((p) => p.slot === from.slot)) {
        updatePhoto(photo.id, to);
        undos.unshift(() => updatePhoto(photo.id, from));
      }
    }
    const meal = findMeal(to.date, to.slot);
    if (meal?.status === 'EATEN' && eatenAt !== undefined && meal.eatenAt !== eatenAt) {
      updateMeal(meal.id, { eatenAt });
      undos.unshift(() => updateMeal(meal.id, { eatenAt: meal.eatenAt }));
    }
    return () => transact(() => undos.forEach((undo) => undo()));
  });
}

/** 끼니의 음식을 모두 지운다. 기록이 없는 끼니로 돌아가고, 사진은 남는다. */
export function removeMeal({ date, slot }: Place): () => void {
  return transact(() => {
    const undos = listDayMeals(date).find((m) => m.slot === slot)!.items.map((item) => removeFood(item.id)).reverse();
    return () => transact(() => undos.forEach((undo) => undo()));
  });
}
