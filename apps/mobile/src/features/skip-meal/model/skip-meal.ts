import { createMeal, findMeal, MEAL_SLOTS, updateMeal, type MealSlot } from '@/entities/meal';
import { getHabitualSkips, saveHabitualSkips } from '@/entities/setting';
import { transact } from '@/shared/db';
import { addDays } from '@/shared/lib';

/** 기록이 없는 끼니를 '안 먹음'으로 적는다. 되돌리는 함수를 돌려준다. */
export function skipMeal(date: string, slot: MealSlot): () => void {
  if (findMeal(date, slot)) return () => {};
  const id = createMeal({ date, slot, status: 'SKIPPED', eatenAt: null });
  return () => {
    // 그 사이 음식을 적었으면 먹은 것으로 두고 지우지 않는다.
    if (findMeal(date, slot)?.status === 'SKIPPED') updateMeal(id, { deleted: true });
  };
}

/** '안 먹음'을 없애 기록이 없는 끼니로 되돌린다. */
export function unskipMeal(date: string, slot: MealSlot): () => void {
  const meal = findMeal(date, slot);
  if (meal?.status !== 'SKIPPED') return () => {};
  updateMeal(meal.id, { deleted: true });
  return () => {
    if (!findMeal(date, slot)) updateMeal(meal.id, { deleted: false });
  };
}

/**
 * 늘 거르는 끼니를 오늘까지 '안 먹음'으로 채운다. 하루에 한 번만 채우므로, 사용자가 지우면 다시 생기지 않는다.
 * 앱을 열지 않은 날도 채운다.
 */
export function applyHabitualSkips(today: string): void {
  const { slots, appliedThrough } = getHabitualSkips();
  if (appliedThrough !== null && appliedThrough >= today) return;
  transact(() => {
    if (slots.length > 0) {
      for (let d = appliedThrough === null ? today : addDays(appliedThrough, 1); d <= today; d = addDays(d, 1)) {
        for (const slot of slots) skipMeal(d, slot);
      }
    }
    saveHabitualSkips({ slots, appliedThrough: today });
  });
}

/** 켜면 오늘부터 '안 먹음'으로 시작하고, 끄면 오늘 채워 둔 것도 없앤다. */
export function setHabitualSkip(slot: MealSlot, on: boolean, today: string): void {
  transact(() => {
    applyHabitualSkips(today);
    const current = getHabitualSkips();
    const slots = MEAL_SLOTS.filter((s) => (s === slot ? on : current.slots.includes(s)));
    saveHabitualSkips({ ...current, slots });
    if (on) skipMeal(today, slot);
    else unskipMeal(today, slot);
  });
}
