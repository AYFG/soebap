import { useLocalSearchParams } from 'expo-router';

import type { MealSlot } from '@/entities/meal';
import { EditMealPage } from '@/pages/meals';

export default function Route() {
  return <EditMealPage {...useLocalSearchParams<{ date: string; slot: MealSlot }>()} />;
}
