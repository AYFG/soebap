import type { useRouter } from 'expo-router';

import type { MealSlot } from '@/entities/meal';
import { localDate } from '@/shared/lib';

/** 식단 화면으로 돌아가 그 끼니를 보인다. 오늘이면 날짜를 고정하지 않는다. */
export function showMeal(router: ReturnType<typeof useRouter>, { date, slot }: { date: string; slot: MealSlot }): void {
  const now = Date.now();
  router.dismissTo({ pathname: '/meals', params: { slot, at: String(now), ...(date === localDate(now) ? {} : { date }) } });
}
