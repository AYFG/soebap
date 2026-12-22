import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { describeFood, type Food } from '@/entities/meal';
import { pendingPhotosQuery, updatePhoto } from '@/entities/meal-photo';
import { confirmPhoto } from '@/features/confirm-meal-photo';
import { FoodForm, recordFoods } from '@/features/log-meal';
import { discardPhoto } from '@/features/queue-meal-photo';
import { SavedFoodPicker } from '@/features/reuse-meal';
import { formatDate } from '@/shared/lib';
import { photoUri } from '@/shared/photos';
import { Button, Header, Screen, showUndo, Txt } from '@/shared/ui';

import { SlotPicker } from './slot-picker';

/** 사진 한 장을 보고 음식을 적어 기록한다. */
export function MealPhotoPage({ id }: { id: string }) {
  const router = useRouter();
  const { data: photos } = useQuery(pendingPhotosQuery);
  const [foods, setFoods] = useState<Food[]>([]);
  const [adding, setAdding] = useState(false);
  const photo = photos?.find((p) => p.id === id);
  if (!photo) {
    return (
      <Screen>
        <Header onBack={() => router.back()} />
      </Screen>
    );
  }

  if (adding) {
    return (
      <Screen>
        <Header title="음식 추가" onBack={() => setAdding(false)} />
        <FoodForm
          initial={null}
          submitLabel="추가"
          onSubmit={(food) => {
            setFoods([...foods, food]);
            setAdding(false);
          }}
        />
      </Screen>
    );
  }

  const { slot, date, takenAt } = photo;
  const save = () => {
    if (!slot) return;
    const undo = confirmPhoto(photo, foods, (f) => recordFoods({ date, slot, eatenAt: takenAt }, f));
    router.back();
    showUndo('사진 확인함', undo);
  };

  return (
    <Screen>
      <Header
        title={formatDate(date)}
        onBack={() => router.back()}
        right={
          <Button
            label="버리기"
            onPress={() => {
              const undo = discardPhoto(id);
              router.back();
              showUndo('사진 버림', undo);
            }}
          />
        }
      />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 16 }}>
        <Image source={{ uri: photoUri(id) }} resizeMethod="resize" resizeMode="cover" style={{ width: '100%', aspectRatio: 4 / 3 }} />
        <View className="gap-4 px-6 pt-4">
          <SlotPicker value={slot} onChange={(next) => updatePhoto(id, { slot: next })} />
          <View className="border-t border-line">
            {foods.map((f, i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`${f.name} 빼기`}
                onPress={() => setFoods(foods.filter((_, j) => j !== i))}
                className="min-h-[64px] flex-row items-center justify-between border-b border-line active:opacity-60"
              >
                <View className="flex-1">
                  <Txt className="text-lg font-semibold">{f.name}</Txt>
                  <Txt className="text-sm text-muted">{describeFood(f)}</Txt>
                </View>
                <Txt className="text-muted">빼기</Txt>
              </Pressable>
            ))}
            <Button label="음식 추가" className="items-start px-0" onPress={() => setAdding(true)} />
          </View>
          <SavedFoodPicker onPick={(f) => setFoods([...foods, f])} />
        </View>
      </ScrollView>
      <View className="px-6 pt-2">
        <Button
          label={slot === null ? '끼니를 고르세요' : foods.length === 0 ? '음식을 추가하세요' : '확인하고 저장'}
          variant="solid"
          disabled={slot === null || foods.length === 0}
          onPress={save}
        />
      </View>
    </Screen>
  );
}
