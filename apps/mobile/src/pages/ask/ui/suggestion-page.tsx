import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';

import { MEAL_SLOT_LABELS } from '@/entities/meal';
import { questionQuery, updateSuggestion, type SuggestedFood } from '@/entities/question';
import { estimateFood } from '@/features/estimate-food';
import { editedSource, FoodForm, FoodList, MealPlace } from '@/features/log-meal';
import { formatDate, useToday } from '@/shared/lib';
import { Header, Screen } from '@/shared/ui';

import { AddButtons } from './suggestion-card';

/** 식단 제안을 고친다. 고친 것은 바로 적어 두어, 넣지 않고 나가도 카드에 남는다. */
export function SuggestionPage({ question: questionId, index: rawIndex }: { question: string; index: string }) {
  const router = useRouter();
  const { today } = useToday();
  const { data: question } = useQuery(questionQuery(questionId));
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const index = Number(rawIndex);
  const suggestion = question?.mealSuggestions?.[index];

  // 음식을 적다가 뒤로 가면 입력 화면만 닫는다.
  useEffect(() => {
    if (editing === null) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setEditing(null);
      return true;
    });
    return () => sub.remove();
  }, [editing]);

  if (!suggestion || suggestion.state !== null) {
    return (
      <Screen>
        <Header onBack={() => router.back()} />
      </Screen>
    );
  }

  const { date, slot, foods } = suggestion;
  const change = (next: SuggestedFood[]) => updateSuggestion(questionId, index, { foods: next });

  if (editing !== null) {
    const original = editing === 'new' ? null : foods[editing]!;
    return (
      <Screen>
        <Header title={original ? '음식 고치기' : '음식 추가'} onBack={() => setEditing(null)} />
        <FoodForm
          initial={original}
          onEstimate={estimateFood}
          submitLabel={original ? '고치기' : '추가'}
          onSubmit={(food, estimated) => {
            if (original) {
              const amountGuessed = original.amountGuessed && food.amount === original.amount;
              change(foods.map((f) => (f === original ? { ...food, source: editedSource(original, food, estimated), amountGuessed } : f)));
            } else {
              change([...foods, { ...food, source: estimated ?? 'MANUAL', amountGuessed: false }]);
            }
            setEditing(null);
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="식단 고치기" onBack={() => router.back()} />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16, gap: 16 }}>
        <MealPlace value={{ date, slot }} today={today} onChange={(place) => updateSuggestion(questionId, index, place)} />
        <FoodList
          foods={foods}
          note={(f) => (f.amountGuessed ? ' · 중량은 짐작' : '')}
          onEdit={setEditing}
          onRemove={(i) => change(foods.filter((_, j) => j !== i))}
        />
      </ScrollView>
      <View className="px-6 pt-2">
        <AddButtons
          target={{ questionId, index }}
          suggestion={suggestion}
          place={`${date === today ? '오늘' : formatDate(date)}${slot ? ` ${MEAL_SLOT_LABELS[slot]}` : ''}`}
          onAdded={() => router.back()}
        />
      </View>
    </Screen>
  );
}
