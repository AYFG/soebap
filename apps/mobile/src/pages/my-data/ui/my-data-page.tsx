import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { connectionQuery, connectionState } from '@/entities/server-connection';
import { formatBytes } from '@/shared/lib';
import { measurePhotos } from '@/shared/photos';
import { Header, Screen, Txt } from '@/shared/ui';

import { EraseSection } from './erase-section';
import { TransferSection } from './transfer-section';

/** 서버 연결과, 내 기록을 꺼내고 넣고 지우는 화면 */
export function MyDataPage() {
  const router = useRouter();
  const [photos] = useState(measurePhotos);
  const { data: connection } = useQuery(connectionQuery);
  return (
    <Screen>
      <Header title="내 데이터" onBack={() => router.back()} />
      <ScrollView className="flex-1">
        <Pressable
          accessibilityRole="button"
          className="min-h-[64px] flex-row items-center justify-between border-b border-line px-6 active:opacity-60"
          onPress={() => router.push('/settings/server')}
        >
          <Txt className="text-lg">서버 연결</Txt>
          <Txt className="text-lg text-muted">{connection === undefined ? '' : connectionState(connection)}</Txt>
        </Pressable>
        <View className="px-6 pb-8">
          <TransferSection />
          <EraseSection />
        </View>
        <View className="min-h-[64px] justify-center border-y border-line px-6 py-3">
          <Txt className="text-lg">기록 백업</Txt>
          <Txt className="mt-1 text-sm text-muted">
            휴대폰의 구글 백업이 켜져 있으면 기록과 질문 대화가 구글 계정에 백업되고, 새 휴대폰에서 돌아옵니다. 음식 사진과 서버 연결은 빠집니다.
          </Txt>
        </View>
        <View className="min-h-[64px] justify-center border-b border-line px-6 py-3">
          <View className="flex-row items-center justify-between">
            <Txt className="text-lg">음식 사진</Txt>
            <Txt className="text-lg text-muted">{photos.count === 0 ? '없음' : `${photos.count}장 · ${formatBytes(photos.bytes)}`}</Txt>
          </View>
          <Txt className="mt-1 text-sm text-muted">이 휴대폰의 쇠밥 안에만 있습니다. 앱을 지우면 함께 지워집니다.</Txt>
        </View>
      </ScrollView>
    </Screen>
  );
}
