import { useLocalSearchParams } from 'expo-router';

import { BodyWeightPage } from '@/pages/body-weight';

export default function Route() {
  return <BodyWeightPage {...useLocalSearchParams<{ date?: string }>()} />;
}
