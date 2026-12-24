import { useNavigationContainerRef, useRouter } from 'expo-router';

import type { MealSlot } from '@/entities/meal';
import { localDate } from '@/shared/lib';

type Place = { date: string; slot: MealSlot };

/** 식단 화면으로 돌아가 그 끼니를 보인다. 오늘이면 날짜를 고정하지 않는다. */
export function showMeal(router: ReturnType<typeof useRouter>, { date, slot }: Place): void {
  const now = Date.now();
  router.dismissTo({ pathname: '/meals', params: { slot, at: String(now), ...(date === localDate(now) ? {} : { date }) } });
}

/** 되돌린 뒤 아직 식단 화면이면 원래 끼니를 다시 보인다. 다른 화면으로 갔으면 끌고 오지 않는다. */
export function useShowMealAgain(): (place: Place) => void {
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  return (place) => {
    const current = navigation.getCurrentRoute() as { name: string } | undefined;
    if (current?.name === 'meals/index') showMeal(router, place);
  };
}
