import { useLocalSearchParams } from 'expo-router';

import { ConversationPage } from '@/pages/ask';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ConversationPage id={id} />;
}
