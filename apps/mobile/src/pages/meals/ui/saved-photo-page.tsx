import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';

import { dayMealsQuery, MEAL_SLOT_LABELS, type MealSlot } from '@/entities/meal';
import { savedPhotoQuery } from '@/entities/meal-photo';
import { deleteMealPhoto } from '@/features/delete-meal-photo';
import { formatDate } from '@/shared/lib';
import { photoUri } from '@/shared/photos';
import { Button, Header, Screen, Txt } from '@/shared/ui';

import { FoodRow } from './food-row';

/** 확인을 마친 사진과 그 사진에서 나온 음식 */
export function SavedPhotoPage({ id }: { id: string }) {
  const { data: photo } = useQuery(savedPhotoQuery(id));
  if (!photo) return <Empty />;
  return <SavedPhoto id={id} date={photo.date} slot={photo.slot} itemIds={photo.itemIds} />;
}

function Empty() {
  const router = useRouter();
  return (
    <Screen>
      <Header onBack={() => router.back()} />
    </Screen>
  );
}

type Props = { id: string; date: string; slot: MealSlot | null; itemIds: string[] | null };

function SavedPhoto({ id, date, slot, itemIds }: Props) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const { data: meals = [] } = useQuery(dayMealsQuery(date));
  const foods = meals.flatMap((m) => m.items).filter((i) => itemIds?.includes(i.id));
  return (
    <Screen>
      <Header
        title={`${formatDate(date)}${slot ? ` ${MEAL_SLOT_LABELS[slot]}` : ''}`}
        onBack={() => router.back()}
        right={<Button label="사진 지우기" disabled={confirming} onPress={() => setConfirming(true)} />}
      />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 16 }}>
        <Image source={{ uri: photoUri(id) }} resizeMethod="resize" resizeMode="contain" accessibilityLabel="음식 사진" style={{ width: '100%', aspectRatio: 3 / 4 }} />
        <View className="px-6 pt-4">
          <Txt className="pb-2 text-muted">{foods.length > 0 ? '이 사진에서 기록한 음식' : '이 사진과 이어진 음식이 없습니다'}</Txt>
          {foods.length > 0 ? (
            <View className="border-t border-line">
              {foods.map((f) => (
                <FoodRow key={f.id} item={f} />
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
      {confirming ? (
        <View accessibilityLiveRegion="polite" className="border-t border-line px-6 pt-4">
          <Txt className="text-lg font-semibold">이 사진을 지울까요?</Txt>
          <Txt className="mt-1 text-muted">음식 기록은 그대로 남습니다. 지운 사진은 되돌릴 수 없습니다.</Txt>
          <View className="mt-3 flex-row gap-2">
            <Button label="취소" variant="line" className="flex-1" onPress={() => setConfirming(false)} />
            <Button
              label="지우기"
              variant="solid"
              className="flex-1"
              onPress={() => {
                router.back();
                deleteMealPhoto(id);
              }}
            />
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
