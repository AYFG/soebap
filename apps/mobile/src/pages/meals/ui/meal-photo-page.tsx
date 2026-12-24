import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Image, ScrollView, View } from 'react-native';

import { estimatedNutrients } from '@/entities/meal';
import { pendingPhotosQuery, photoFoods, updatePhoto, type PhotoFood } from '@/entities/meal-photo';
import { connectionQuery } from '@/entities/server-connection';
import { describeAnalysis, retryAnalysis, useAnalysisState } from '@/features/analyze-meal-photo';
import { confirmPhoto } from '@/features/confirm-meal-photo';
import { estimateFood } from '@/features/estimate-food';
import { addFoods, copySavedFood, editedSource, FoodForm, FoodList, SlotPicker } from '@/features/log-meal';
import { discardPhoto } from '@/features/queue-meal-photo';
import { SavedFoodPicker } from '@/features/reuse-meal';
import { formatDate } from '@/shared/lib';
import { photoUri } from '@/shared/photos';
import { Button, Header, Screen, showUndo, Txt } from '@/shared/ui';

/** 사진 한 장을 보고 음식을 확인하거나 적어 기록한다. 고친 것은 바로 적어 두어, 저장하지 않고 나가도 남는다. */
export function MealPhotoPage({ id }: { id: string }) {
  const router = useRouter();
  const { data: photos } = useQuery(pendingPhotosQuery);
  const { data: connection } = useQuery(connectionQuery);
  const { runningId, paused } = useAnalysisState();
  /** 고치는 음식의 순서. 새로 적으면 'new' */
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const photo = photos?.find((p) => p.id === id);

  // 음식을 적다가 뒤로 가면 입력 화면만 닫는다.
  useEffect(() => {
    if (editing === null) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setEditing(null);
      return true;
    });
    return () => sub.remove();
  }, [editing]);

  if (!photo) {
    return (
      <Screen>
        <Header onBack={() => router.back()} />
      </Screen>
    );
  }

  const foods = photoFoods(photo);
  const change = (draft: PhotoFood[]) => updatePhoto(id, { draft });
  const add = (food: PhotoFood) => change([...foods, food]);
  const analysis = describeAnalysis(photo, { connected: !!connection && !connection.revoked, running: runningId === id, paused });
  const canRetry = !!connection && !connection.revoked && (photo.analysisError !== null || photo.foods?.length === 0);

  if (editing !== null) {
    const original = editing === 'new' ? null : foods[editing]!;
    return (
      <Screen>
        <Header title={original ? '음식 고치기' : '음식 추가'} onBack={() => setEditing(null)} />
        <FoodForm
          initial={original}
          estimated={original ? estimatedNutrients(original, original.estimated ? { estimated: original.estimated } : null) : []}
          onEstimate={estimateFood}
          submitLabel={original ? '고치기' : '추가'}
          onSubmit={(food, source, { estimated }) => {
            if (original) {
              change(foods.map((f) => (f === original ? { ...food, source: editedSource(original, food, source), estimated } : f)));
            } else {
              add({ ...food, source: source ?? 'MANUAL', estimated });
            }
            setEditing(null);
          }}
        />
      </Screen>
    );
  }

  const { slot, date, takenAt } = photo;
  const save = () => {
    if (!slot) return;
    const undo = confirmPhoto(photo, foods, (f) => addFoods({ date, slot, eatenAt: takenAt }, f));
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
          {analysis && (!photo.foods || photo.foods.length === 0) ? (
            <View className="flex-row items-center justify-between">
              <Txt accessibilityLiveRegion="polite" className="flex-1 text-muted">
                {analysis}
              </Txt>
              {canRetry ? <Button label="다시 분석" variant="line" onPress={() => retryAnalysis(id)} /> : null}
            </View>
          ) : null}
          <FoodList
            foods={foods}
            estimated={foods.some((f) => f.source !== 'MANUAL' && f.kcal !== null)}
            note={(f) => (f.unsure ? ' · 확실하지 않음' : '')}
            onEdit={setEditing}
            onRemove={(i) => change(foods.filter((_, j) => j !== i))}
          />
          <SavedFoodPicker
            onPick={(saved) => {
              const { guess: _guess, error: _error, ...food } = copySavedFood(saved);
              add(food);
            }}
          />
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
