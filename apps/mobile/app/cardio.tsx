import { useLocalSearchParams } from 'expo-router';

import { CardioPage } from '@/pages/cardio';

export default function Route() {
  return <CardioPage {...useLocalSearchParams<{ id?: string; date?: string; sessionId?: string }>()} />;
}
