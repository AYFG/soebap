import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { FlatList, Image, Pressable, View } from 'react-native';

import { pendingPhotosQuery, updatePhoto } from '@/entities/meal-photo';
import { formatDate } from '@/shared/lib';
import { photoUri } from '@/shared/photos';
import { Header, Screen, Txt } from '@/shared/ui';

import { SlotPicker } from './slot-picker';

/** 확인할 사진 */
export function MealPhotosPage() {
  const router = useRouter();
  const { data: photos } = useQuery(pendingPhotosQuery);
  return (
    <Screen>
      <Header title="확인할 사진" onBack={() => router.back()} />
      <FlatList
        data={photos}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
        ListHeaderComponent={
          <Txt className="pb-4 text-muted">확인하고 저장하기 전에는 기록으로 치지 않습니다. 사진을 눌러 음식을 적으세요.</Txt>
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
              <SlotPicker value={p.slot} onChange={(slot) => updatePhoto(p.id, { slot })} />
            </View>
          </View>
        )}
      />
    </Screen>
  );
}
