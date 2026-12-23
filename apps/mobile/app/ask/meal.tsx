import { useLocalSearchParams } from 'expo-router';

import { SuggestionPage } from '@/pages/ask';

export default function Route() {
  return <SuggestionPage {...useLocalSearchParams<{ question: string; index: string }>()} />;
}
