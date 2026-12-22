import { useLocalSearchParams } from 'expo-router';

import { RoutineEditPage } from '@/pages/routines';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RoutineEditPage id={id} />;
}
