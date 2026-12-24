import { useLocalSearchParams } from 'expo-router';

import type { MealSlot } from '@/entities/meal';
import { MealsPage } from '@/pages/meals';

export default function Route() {
  return <MealsPage {...useLocalSearchParams<{ date?: string; slot?: MealSlot; at?: string }>()} />;
}
