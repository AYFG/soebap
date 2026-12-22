import { useLocalSearchParams } from 'expo-router';

import { ExerciseProgressPage } from '@/pages/progress';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExerciseProgressPage id={id} />;
}
