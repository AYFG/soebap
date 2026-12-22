import { useLocalSearchParams } from 'expo-router';

import type { MealSlot } from '@/entities/meal';
import { FoodPage } from '@/pages/meals';

export default function Route() {
  return <FoodPage {...useLocalSearchParams<{ id?: string; date?: string; slot?: MealSlot }>()} />;
}
