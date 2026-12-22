import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { routinesQuery } from '@/entities/routine';
import { activeWorkoutQuery } from '@/entities/workout';
import { startWorkout } from '@/features/start-workout';
import { requestNotificationPermission } from '@/shared/notifications';
import { Button, Header, Screen, Txt } from '@/shared/ui';
import { NextRoutineCard } from '@/widgets/next-routine-card';

export function HomePage() {
  const router = useRouter();
  const { data } = useQuery(routinesQuery);
  const { data: active } = useQuery(activeWorkoutQuery);
  /** 다음 차례가 아닌 루틴을 골랐을 때만. 차례가 바뀌면 버린다. */
  const [picked, setPicked] = useState<{ id: string; nextId: string } | null>(null);

  if (!data || active === undefined) return <Screen>{null}</Screen>;

  const routines = data.routines.filter((r) => r.exercises.length > 0);
  const pickedId = picked && picked.nextId === data.nextId && routines.some((r) => r.id === picked.id) ? picked.id : null;
  const activeRoutineId = active?.session.routineId;
  const selectedId =
    (activeRoutineId && routines.some((r) => r.id === activeRoutineId) ? activeRoutineId : null) ?? pickedId ?? data.nextId;

  const start = () => {
    if (!selectedId) return;
    startWorkout(selectedId);
    router.push('/workout');
    void requestNotificationPermission();
  };

  return (
    <Screen>
      <Header
        left={
          <View className="flex-row">
            <Button label="지난 기록" onPress={() => router.push('/history')} />
            <Button label="성장" onPress={() => router.push('/progress')} />
          </View>
        }
        right={<Button label="설정" onPress={() => router.push('/settings')} />}
      />
      {selectedId ? (
        <NextRoutineCard
          routines={active ? routines.filter((r) => r.id === selectedId) : routines}
          letterOf={(id) => data.routines.findIndex((r) => r.id === id)}
          selectedId={selectedId}
          onSelect={(id) => data.nextId && setPicked({ id, nextId: data.nextId })}
        />
      ) : (
        <View className="flex-1 justify-center px-6">
          <Txt className="text-3xl font-black">{active ? '운동 중' : '루틴이 없습니다'}</Txt>
        </View>
      )}
      <View className="px-6">
        {active ? (
          <Button label="이어서 하기" variant="solid" onPress={() => router.push('/workout')} />
        ) : selectedId ? (
          <Button label="운동 시작" variant="solid" onPress={start} />
        ) : (
          <Button label="루틴 만들기" variant="solid" onPress={() => router.push('/routines/new')} />
        )}
        <View className="-mx-3 mt-2 flex-row justify-between">
          <Button label="식단" onPress={() => router.push('/meals')} />
          <Button label="체중" onPress={() => router.push('/body-weight')} />
          {active ? null : <Button label="유산소" onPress={() => router.push('/cardio')} />}
        </View>
      </View>
    </Screen>
  );
}
