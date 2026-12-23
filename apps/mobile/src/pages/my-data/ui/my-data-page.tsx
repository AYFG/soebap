import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';

import { Header, Screen } from '@/shared/ui';

import { EraseSection } from './erase-section';
import { TransferSection } from './transfer-section';

/** 내 기록을 꺼내고 넣고 지우는 화면 */
export function MyDataPage() {
  const router = useRouter();
  return (
    <Screen>
      <Header title="내 데이터" onBack={() => router.back()} />
      <ScrollView className="flex-1" contentContainerClassName="px-6 pb-6">
        <TransferSection />
        <EraseSection />
      </ScrollView>
    </Screen>
  );
}
