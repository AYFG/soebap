import { useLocalSearchParams } from 'expo-router';

import type { CardioKind } from '@/entities/cardio';
import { CardioProgressPage } from '@/pages/progress';

export default function Route() {
  const { kind } = useLocalSearchParams<{ kind: CardioKind }>();
  return <CardioProgressPage kind={kind} />;
}
