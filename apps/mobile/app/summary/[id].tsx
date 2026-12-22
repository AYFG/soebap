import { useLocalSearchParams } from 'expo-router';

import { WorkoutSummaryPage } from '@/pages/active-workout';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WorkoutSummaryPage id={id} />;
}
