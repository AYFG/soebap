import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { BODY_PART_LABELS, BODY_PARTS, EQUIPMENT_LABELS, exercisesQuery, hiddenExercisesQuery } from '@/entities/exercise';
import { CreateExerciseForm } from '@/features/create-exercise';
import { unhideExercise } from '@/features/edit-exercise';
import { Button, Header, Screen, showUndo, Txt } from '@/shared/ui';

/** 모든 종목. 누르면 고치고, 숨긴 종목은 아래에서 다시 꺼낸다. */
export function ExerciseListPage() {
  const router = useRouter();
  const { data: exercises = [] } = useQuery(exercisesQuery);
  const { data: hidden = [] } = useQuery(hiddenExercisesQuery);
  const [creating, setCreating] = useState(false);

  if (creating) {
    return (
      <Screen>
        <Header title="종목 만들기" onBack={() => setCreating(false)} />
        <CreateExerciseForm onCreated={() => setCreating(false)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="종목" onBack={() => router.back()} right={<Button label="종목 만들기" onPress={() => setCreating(true)} />} />
      <ScrollView className="flex-1">
        {BODY_PARTS.map((part) => {
          const own = exercises.filter((e) => e.bodyPart === part);
          if (own.length === 0) return null;
          return (
            <View key={part}>
              <Txt className="border-b border-line px-6 pb-2 pt-5 text-muted">{BODY_PART_LABELS[part]}</Txt>
              {own.map((e) => (
                <Pressable
                  key={e.id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/settings/exercises/[id]', params: { id: e.id } })}
                  className="min-h-[56px] flex-row items-center justify-between gap-3 px-6 py-3 active:opacity-60"
                >
                  <Txt className="flex-1 text-lg">{e.name}</Txt>
                  <Txt className="text-sm text-muted">{EQUIPMENT_LABELS[e.equipment]}</Txt>
                </Pressable>
              ))}
            </View>
          );
        })}
        {hidden.length > 0 ? (
          <View>
            <Txt className="border-b border-line px-6 pb-2 pt-8 text-muted">숨긴 종목</Txt>
            {hidden.map((e) => (
              <View key={e.id} className="min-h-[56px] flex-row items-center justify-between gap-3 pl-6 pr-3">
                <Txt className="flex-1 text-lg text-muted">{e.name}</Txt>
                <Button label="다시 꺼내기" accessibilityLabel={`${e.name} 다시 꺼내기`} onPress={() => showUndo(`${e.name} 다시 꺼냄`, unhideExercise(e.id))} />
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
