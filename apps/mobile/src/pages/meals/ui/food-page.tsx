import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { estimatedNutrients, getEstimate, getMeal, getMealItem, MEAL_SLOT_LABELS, slotAt, type MealSlot } from '@/entities/meal';
import { estimateFood } from '@/features/estimate-food';
import { FoodForm, MealPlace, moveFood, recordFoods, removeFood, saveEditedFood, SlotPicker } from '@/features/log-meal';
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
  const [estimate] = useState(() => (id ? getEstimate(id) : null));
  const [from] = useState(() => {
    const meal = original && getMeal(original.mealId);
    return meal && { date: meal.date, slot: meal.slot };
  });
  const [place, setPlace] = useState(from);
  // 적는 동안 자정이 지나도 처음 고른 날짜에 적고, 오늘이 아니면 날짜를 보인다.
  const [opened] = useState(() => Date.now());
  const { today } = useToday();
  const day = date ?? localDate(opened);
  const [target, setTarget] = useState(() => slot ?? slotAt(opened));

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
      {original ? null : (
        <View className="px-6 pb-4">
          <SlotPicker value={target} onChange={setTarget} />
        </View>
      )}
      <FoodForm
        initial={original}
        estimated={original ? estimatedNutrients(original, estimate) : []}
        guess={estimate}
        filling={!!estimate && estimate.wanted.length > 0 && estimate.error === null}
        onEstimate={estimateFood}
        submitLabel={original ? '저장' : '추가'}
        onSubmit={(food, source, info) => {
          if (original) {
            const undoEdit = saveEditedFood(original, { food, source, ...info });
            if (!place || !from || (place.date === from.date && place.slot === from.slot)) return leave(`${food.name} 고침`, undoEdit);
            const undoMove = moveFood(original.id, place);
            const to = `${place.date === from.date ? '' : `${formatDate(place.date)} `}${MEAL_SLOT_LABELS[place.slot]}`;
            return leave(`${food.name}, ${to}으로 옮김`, () => {
              undoMove();
              undoEdit();
            });
          }
          const eatenAt = day === localDate(Date.now()) ? Date.now() : null;
          leave(`${MEAL_SLOT_LABELS[target]}에 ${food.name} 기록함`, recordFoods({ date: day, slot: target, eatenAt }, [{ ...food, source: source ?? 'MANUAL', ...info }]));
        }}
      >
        {place ? <MealPlace value={place} today={today} onChange={setPlace} /> : null}
      </FoodForm>
    </Screen>
  );
}
