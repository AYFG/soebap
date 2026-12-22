import { useLocalSearchParams } from 'expo-router';

import { MealPhotoPage } from '@/pages/meals';

export default function Route() {
  return <MealPhotoPage {...useLocalSearchParams<{ id: string }>()} />;
}
