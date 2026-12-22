import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import {
  activeWorkoutQuery,
  getWorkout,
  isRemaining,
  lastCompletedSet,
  reopenSession,
  workoutSummaryQuery,
} from '@/entities/workout';
import { undoFinalSet } from '@/features/complete-set';
import { formatClock, formatVolume } from '@/shared/lib';
import { BigText, Button, Screen, Txt } from '@/shared/ui';

export function WorkoutSummaryPage({ id }: { id: string }) {
  const router = useRouter();
  const { data: summary } = useQuery(workoutSummaryQuery(id));
  const { data: active } = useQuery(activeWorkoutQuery);
  if (!summary) return <Screen>{null}</Screen>;

  // 마지막 세트를 완료해 저절로 끝났으면 그 세트를 되돌리고, 아니면 그대로 이어서 한다.
  const exercises = getWorkout(id)?.exercises ?? [];
  const last = lastCompletedSet(exercises);
  const lastOwner = exercises.find((e) => e.id === last?.sessionExerciseId);
  const endedBySet = !exercises.some(isRemaining) && lastOwner?.status === 'IN_PROGRESS';

  const resume = () => {
    const ok = endedBySet ? undoFinalSet(id) !== null : reopenSession(id, Date.now());
    if (ok) router.replace('/workout');
  };

  return (
    <Screen>
      <View className="flex-1 justify-center px-6">
        <Txt className="text-muted">운동 시간</Txt>
        <BigText max={150}>{formatClock(summary.durationSeconds ?? 0)}</BigText>
        <View className="mt-8 flex-row">
          <View className="flex-1">
            <Txt className="text-muted">세트</Txt>
            <Txt className="text-4xl font-black">{summary.setCount}</Txt>
          </View>
          <View className="flex-1">
            <Txt className="text-muted">볼륨</Txt>
            <Txt className="text-4xl font-black">{formatVolume(summary.volumeKg)}kg</Txt>
          </View>
        </View>
        {summary.volumeIncomplete ? (
          <Txt className="mt-4 text-muted">체중 기록이 없어 맨몸 종목은 볼륨에서 뺐습니다.</Txt>
        ) : null}
        {summary.session.autoFinished ? (
          <Txt className="mt-4 text-muted">입력이 없어 마지막 세트를 완료한 시각으로 자동 종료했습니다.</Txt>
        ) : null}
      </View>
      <View className="gap-2 px-6">
        <Button label="확인" variant="solid" onPress={() => router.dismissTo('/')} />
        {active === null ? <Button label={endedBySet ? '마지막 세트 되돌리기' : '이어서 하기'} onPress={resume} /> : null}
      </View>
    </Screen>
  );
}
