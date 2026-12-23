import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { FlatList, Image, Pressable, View } from 'react-native';

import { pendingPhotosQuery, updatePhoto } from '@/entities/meal-photo';
import { connectionQuery } from '@/entities/server-connection';
import { describeAnalysis, useAnalysisState } from '@/features/analyze-meal-photo';
import { SlotPicker } from '@/features/log-meal';
import { formatDate } from '@/shared/lib';
import { photoUri } from '@/shared/photos';
import { Header, Screen, Txt } from '@/shared/ui';

/** 확인할 사진 */
export function MealPhotosPage() {
  const router = useRouter();
  const { data: photos } = useQuery(pendingPhotosQuery);
  const { data: connection } = useQuery(connectionQuery);
  const { runningId, paused } = useAnalysisState();
  const connected = !!connection && !connection.revoked;
  return (
    <Screen>
      <Header title="확인할 사진" onBack={() => router.back()} />
      <FlatList
        data={photos}
        extraData={[connected, runningId, paused]}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
        ListHeaderComponent={
          <Txt className="pb-4 text-muted">확인하고 저장하기 전에는 기록으로 치지 않습니다. 사진을 눌러 음식을 {connected ? '확인하세요' : '적으세요'}.</Txt>
        }
        ListEmptyComponent={<Txt className="text-lg">{photos ? '없음' : ''}</Txt>}
        renderItem={({ item: p }) => (
          <View className="flex-row gap-4 border-t border-line py-4">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${formatDate(p.date)} 사진 확인하기`}
              onPress={() => router.push({ pathname: '/meals/photos/[id]', params: { id: p.id } })}
              className="active:opacity-60"
            >
              <Image source={{ uri: photoUri(p.id) }} resizeMethod="resize" className="h-24 w-24" />
            </Pressable>
            <View className="flex-1 justify-between">
              <Txt>
                {formatDate(p.date)}
                {p.takenAt === null ? <Txt className="text-muted"> · 찍은 시각 모름</Txt> : null}
              </Txt>
              <Txt numberOfLines={2} className="py-1 text-sm text-muted">
                {describeAnalysis(p, { connected, running: runningId === p.id, paused })}
              </Txt>
              <SlotPicker value={p.slot} onChange={(slot) => updatePhoto(p.id, { slot })} />
            </View>
          </View>
        )}
      />
    </Screen>
  );
}
