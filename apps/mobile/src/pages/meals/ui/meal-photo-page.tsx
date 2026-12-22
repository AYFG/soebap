import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { describeFood } from '@/entities/meal';
import { pendingPhotosQuery, updatePhoto } from '@/entities/meal-photo';
import { connectionQuery } from '@/entities/server-connection';
import { describeAnalysis, retryAnalysis, useAnalysisState } from '@/features/analyze-meal-photo';
import { confirmPhoto, type PhotoFood } from '@/features/confirm-meal-photo';
import { FoodForm, recordFoods } from '@/features/log-meal';
import { discardPhoto } from '@/features/queue-meal-photo';
import { SavedFoodPicker } from '@/features/reuse-meal';
import { formatDate } from '@/shared/lib';
import { photoUri } from '@/shared/photos';
import { Button, Header, Screen, showUndo, Txt } from '@/shared/ui';

import { SlotPicker } from './slot-picker';

type Row = PhotoFood & { /** 분석이 자신 없어 한 음식 */ unsure?: boolean };

/** 사진 한 장을 보고 음식을 확인하거나 적어 기록한다. */
export function MealPhotoPage({ id }: { id: string }) {
  const router = useRouter();
  const { data: photos } = useQuery(pendingPhotosQuery);
  const { data: connection } = useQuery(connectionQuery);
  const { runningId, paused } = useAnalysisState();
  /** 직접 손댄 목록. 손대기 전에는 분석한 음식을 그대로 보여준다. */
  const [edited, setEdited] = useState<Row[] | null>(null);
  /** 고치는 음식의 순서. 새로 적으면 'new' */
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const photo = photos?.find((p) => p.id === id);
  if (!photo) {
    return (
      <Screen>
        <Header onBack={() => router.back()} />
      </Screen>
    );
  }

  const foods: Row[] =
    edited ?? (photo.foods ?? []).map(({ confidence, ...f }) => ({ ...f, source: 'AI' as const, unsure: confidence === 'LOW' }));
  const add = (row: Row) => setEdited([...foods, row]);
  const analysis = describeAnalysis(photo, { connected: !!connection && !connection.revoked, running: runningId === id, paused });
  const canRetry = !!connection && !connection.revoked && (photo.analysisError !== null || photo.foods?.length === 0);

  if (editing !== null) {
    const original = editing === 'new' ? null : foods[editing]!;
    return (
      <Screen>
        <Header title={original ? '음식 고치기' : '음식 추가'} onBack={() => setEditing(null)} />
        <FoodForm
          initial={original}
          submitLabel={original ? '고치기' : '추가'}
          onSubmit={(food) => {
            if (original) {
              const source = original.source === 'AI' ? 'AI_EDITED' : original.source;
              setEdited(foods.map((f) => (f === original ? { ...food, source } : f)));
            } else {
              add({ ...food, source: 'MANUAL' });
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
    const undo = confirmPhoto(photo, foods.map(({ unsure: _, ...f }) => f), (f) => recordFoods({ date, slot, eatenAt: takenAt }, f));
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
          <View className="border-t border-line">
            {foods.map((f, i) => (
              <View key={i} className="min-h-[64px] flex-row items-center border-b border-line">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${f.name}, ${describeFood(f)}, 고치기`}
                  onPress={() => setEditing(i)}
                  className="min-h-[64px] flex-1 justify-center active:opacity-60"
                >
                  <Txt className="text-lg font-semibold">{f.name}</Txt>
                  <Txt className="text-sm text-muted">
                    {describeFood(f)}
                    {f.unsure ? ' · 확실하지 않음' : ''}
                  </Txt>
                </Pressable>
                <Button label="빼기" accessibilityLabel={`${f.name} 빼기`} onPress={() => setEdited(foods.filter((_, j) => j !== i))} />
              </View>
            ))}
            {foods.some((f) => f.source !== 'MANUAL') ? <Txt className="pt-3 text-sm text-muted">칼로리와 단백질은 사진으로 추정한 값입니다.</Txt> : null}
            <Button label="음식 추가" className="items-start px-0" onPress={() => setEditing('new')} />
          </View>
          <SavedFoodPicker onPick={({ name, amount, kcal, proteinG }) => add({ name, amount, kcal, proteinG, source: 'MANUAL' })} />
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
