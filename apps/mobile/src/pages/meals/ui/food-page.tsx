import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { eatenAtFor, estimatedNutrients, getEstimate, getMeal, getMealItem, MEAL_SLOT_LABELS, slotAt, type MealSlot } from '@/entities/meal';
import { estimateFood } from '@/features/estimate-food';
import { FoodForm, MealPlace, moveFood, recordFoods, removeFood, saveEditedFood, SlotPicker } from '@/features/log-meal';
import { formatDate, localDate, useToday } from '@/shared/lib';
import { Button, Header, Screen, showUndo } from '@/shared/ui';

import { showMeal, useShowMealAgain } from '../lib/show-meal';

type Props = {
  /** 고칠 음식. 빼면 새로 적는다. */
  id?: string;
  date?: string;
  slot?: MealSlot;
};

export function FoodPage({ id, date, slot }: Props) {
  const router = useRouter();
  const showAgain = useShowMealAgain();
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

  /** moved 는 처음과 다른 끼니에 적었을 때 보여줄 끼니와, 되돌리면 다시 보여줄 끼니 */
  const leave = (message: string, undo: () => void, moved?: Record<'to' | 'from', { date: string; slot: MealSlot }>) => {
    if (moved) showMeal(router, moved.to);
    else router.back();
    showUndo(message, () => {
      undo();
      if (moved) showAgain(moved.from);
    });
  };

  return (
    <Screen>
      <Header
        title={original ? '음식 고치기' : `${day === today ? '' : `${formatDate(day)} `}음식 추가`}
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
        unknown={estimate?.error === 'UNKNOWN_FOOD'}
        onEstimate={estimateFood}
        submitLabel={original ? '저장' : '추가'}
        onSubmit={(food, source, info, undoMenu) => {
          if (original) {
            const undoSaved = saveEditedFood(original, { food, source, ...info });
            const undoEdit = () => {
              undoSaved();
              undoMenu();
            };
            if (!place || !from || (place.date === from.date && place.slot === from.slot)) return leave(`${food.name} 고침`, undoEdit);
            const undoMove = moveFood(original.id, place);
            const to = `${place.date === from.date ? '' : `${formatDate(place.date)} `}${MEAL_SLOT_LABELS[place.slot]}`;
            const undo = () => {
              undoMove();
              undoEdit();
            };
            return leave(`${food.name}, ${to}으로 옮김`, undo, { to: place, from });
          }
          const undo = recordFoods({ date: day, slot: target, eatenAt: eatenAtFor(day, target) }, [{ ...food, source: source ?? 'MANUAL', ...info }]);
          leave(`${MEAL_SLOT_LABELS[target]}에 ${food.name} 기록함`, undo, !slot || target === slot ? undefined : { to: { date: day, slot: target }, from: { date: day, slot } });
        }}
      >
        {place ? <MealPlace value={place} today={today} onChange={setPlace} /> : null}
      </FoodForm>
    </Screen>
  );
}
