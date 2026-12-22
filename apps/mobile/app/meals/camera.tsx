import { useLocalSearchParams } from 'expo-router';

import type { MealSlot } from '@/entities/meal';
import { MealCameraPage } from '@/pages/meals';

export default function Route() {
  return <MealCameraPage {...useLocalSearchParams<{ slot?: MealSlot }>()} />;
}
