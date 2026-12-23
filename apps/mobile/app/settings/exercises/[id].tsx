import { useLocalSearchParams } from 'expo-router';

import { ExerciseEditPage } from '@/pages/exercises';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExerciseEditPage id={id} />;
}
