import { useLocalSearchParams } from 'expo-router';

import { SavedPhotoPage } from '@/pages/meals';

export default function Route() {
  return <SavedPhotoPage {...useLocalSearchParams<{ id: string }>()} />;
}
