import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, ScrollView, View } from 'react-native';

import { dayMealsQuery, describeMeal, findMeal, MEAL_SLOT_LABELS, type MealSlot } from '@/entities/meal';
import { formatTimeInput, MealPlace, moveMeal, parseEatenAt, removeMeal, timeText } from '@/features/log-meal';
import { formatDate, useToday } from '@/shared/lib';
import { Button, ConfirmBar, Header, Screen, showUndo, TextField, Txt } from '@/shared/ui';

import { showMeal, useShowMealAgain } from '../lib/show-meal';

type Props = { date: string; slot: MealSlot };

/** 등록한 끼니의 날짜, 끼니, 먹은 시각을 고친다. 음식과 사진은 그대로 따라간다. */
export function EditMealPage({ date, slot }: Props) {
  const router = useRouter();
  const showAgain = useShowMealAgain();
  const { today } = useToday();
  const [from] = useState({ date, slot });
  const [place, setPlace] = useState(from);
  const [eatenAt] = useState(() => findMeal(date, slot)?.eatenAt ?? null);
  const before = timeText(eatenAt);
  const [time, setTime] = useState(before);
  const [confirming, setConfirming] = useState(false);
  const { data: meals } = useQuery(dayMealsQuery(from.date));
  const { data: targets } = useQuery(dayMealsQuery(place.date));

  const meal = meals?.find((m) => m.slot === from.slot);
  const moved = place.date !== from.date || place.slot !== from.slot;
  const target = targets?.find((m) => m.slot === place.slot);
  const joins = moved && target?.status === 'EATEN';
  // 손대지 않은 시각은 적혀 있던 그대로 둔다.
  const eaten = time === before && place.date === from.date ? { eatenAt } : parseEatenAt(place.date, time);
  const error = 'error' in eaten ? eaten.error : null;
  const to = `${place.date === from.date ? '' : `${formatDate(place.date)} `}${MEAL_SLOT_LABELS[place.slot]}`;

  const save = () => {
    if ('error' in eaten) return;
    // 이미 음식이 있는 끼니에 더할 때는, 시각을 직접 고쳤을 때만 그 끼니의 시각을 바꾼다.
    const undo = moveMeal(from, place, time === before && (joins || !moved) ? undefined : eaten.eatenAt);
    if (moved) showMeal(router, place);
    else router.back();
    showUndo(moved ? `${MEAL_SLOT_LABELS[from.slot]}, ${to}으로 옮김` : '먹은 시각 고침', () => {
      undo();
      if (moved) showAgain(from);
    });
  };

  const remove = () => {
    const undo = removeMeal(from);
    router.back();
    showUndo(`${MEAL_SLOT_LABELS[from.slot]} 식단 지움`, undo);
  };

  return (
    <Screen>
      <Header
        title={`${from.date === today ? '' : `${formatDate(from.date)} `}${MEAL_SLOT_LABELS[from.slot]} 고치기`}
        onBack={() => router.back()}
        right={
          <Button
            label="모두 지우기"
            disabled={confirming}
            onPress={() => {
              Keyboard.dismiss();
              setConfirming(true);
            }}
          />
        }
      />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16, gap: 20 }} keyboardShouldPersistTaps="handled">
        <Txt className="text-lg font-semibold">{meal ? describeMeal(meal) : ''}</Txt>
        <MealPlace value={place} today={today} onChange={setPlace} />
        <View>
          <TextField label="먹은 시각 (선택)" keyboardType="number-pad" maxLength={5} placeholder="08:30" value={time} onChange={(t) => setTime(formatTimeInput(t))} />
          {error ? (
            <Txt accessibilityLiveRegion="polite" className="mt-2 text-sm text-muted">
              {error}
            </Txt>
          ) : null}
        </View>
        {joins ? <Txt className="text-sm text-muted">{`${to}에 이미 있는 음식에 더합니다: ${describeMeal(target)}`}</Txt> : null}
      </ScrollView>
      {confirming ? (
        <ConfirmBar
          title={`${MEAL_SLOT_LABELS[from.slot]} 식단을 모두 지울까요?`}
          text={`음식 ${meal?.items.length ?? 0}개를 지웁니다. 사진은 그대로 남습니다. 지운 직후에만 되돌릴 수 있습니다.`}
          onCancel={() => setConfirming(false)}
          onConfirm={remove}
        />
      ) : (
        <View className="px-6 pt-2">
          <Button label={moved ? `${to}으로 옮기기` : '저장'} variant="solid" disabled={error !== null || (!moved && time === before)} onPress={save} />
        </View>
      )}
    </Screen>
  );
}
