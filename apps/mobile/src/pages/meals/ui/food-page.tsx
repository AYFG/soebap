import { useRouter } from 'expo-router';
import { useState } from 'react';

import { getMealItem, MEAL_SLOT_LABELS, slotAt, type MealSlot } from '@/entities/meal';
import { estimateFood } from '@/features/estimate-food';
import { editFood, FoodForm, recordFoods, removeFood } from '@/features/log-meal';
import { formatDate, localDate, useToday } from '@/shared/lib';
import { Button, Header, Screen, showUndo } from '@/shared/ui';

type Props = {
  /** 고칠 음식. 빼면 새로 적는다. */
  id?: string;
  date?: string;
  slot?: MealSlot;
};

export function FoodPage({ id, date, slot }: Props) {
  const router = useRouter();
  const [original] = useState(() => (id ? getMealItem(id) : null));
  // 적는 동안 자정이 지나도 처음 고른 날짜에 적고, 오늘이 아니면 날짜를 보인다.
  const [opened] = useState(() => Date.now());
  const { today } = useToday();
  const day = date ?? localDate(opened);
  const target = slot ?? slotAt(opened);

  const leave = (message: string, undo: () => void) => {
    router.back();
    showUndo(message, undo);
  };

  return (
    <Screen>
      <Header
        title={original ? '음식 고치기' : `${day === today ? '' : `${formatDate(day)} `}${MEAL_SLOT_LABELS[target]}에 음식 추가`}
        onBack={() => router.back()}
        right={original ? <Button label="지우기" onPress={() => leave(`${original.name} 지움`, removeFood(original.id))} /> : undefined}
      />
      <FoodForm
        initial={original}
        onEstimate={estimateFood}
        submitLabel={original ? '저장' : '추가'}
        onSubmit={(food, source) => {
          if (original) return leave(`${food.name} 고침`, editFood(original.id, food, source));
          const eatenAt = day === localDate(Date.now()) ? Date.now() : null;
          leave(`${food.name} 기록함`, recordFoods({ date: day, slot: target, eatenAt }, [{ ...food, source: source ?? 'MANUAL' }]));
        }}
      />
    </Screen>
  );
}
