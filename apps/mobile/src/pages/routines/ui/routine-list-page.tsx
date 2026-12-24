import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { routinesQuery } from '@/entities/routine';
import { routineLetter } from '@/shared/lib';
import { Button, Header, Screen, Txt } from '@/shared/ui';

export function RoutineListPage() {
  const router = useRouter();
  const { data } = useQuery(routinesQuery);
  return (
    <Screen>
      <Header title="루틴" onBack={() => router.back()} />
      <ScrollView className="flex-1">
        {data?.routines.map((routine) => (
          <Pressable
            key={routine.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/routines/[id]', params: { id: routine.id } })}
            className="min-h-[96px] flex-row items-center border-b border-line px-6 active:opacity-60"
          >
            <Txt className="min-w-[72px] font-black" style={{ fontSize: 64, lineHeight: 72 }}>
              {routineLetter(routine.position)}
            </Txt>
            <View className="flex-1">
              <Txt className="text-lg font-semibold">{routine.name}</Txt>
              <Txt className="text-sm text-muted">{routine.exercises.length}종목</Txt>
            </View>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/settings/exercises')}
          className="min-h-[64px] justify-center border-b border-line px-6 active:opacity-60"
        >
          <Txt className="text-lg">종목</Txt>
        </Pressable>
      </ScrollView>
      <View className="px-6 pt-2">
        <Button label="루틴 만들기" variant="solid" onPress={() => router.push('/routines/new')} />
      </View>
    </Screen>
  );
}
