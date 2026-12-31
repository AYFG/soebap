import { useLocalSearchParams } from 'expo-router';

import { WorkoutSummaryPage } from '@/pages/active-workout';

export default function Route() {
  const { id, resume } = useLocalSearchParams<{ id: string; resume?: string }>();
  return <WorkoutSummaryPage id={id} resume={resume === '1'} />;
}
