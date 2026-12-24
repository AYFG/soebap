import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { CARDIO_KIND_LABELS, describeCardio, sessionCardioQuery } from '@/entities/cardio';
import {
  activeWorkoutQuery,
  getWorkout,
  isRemaining,
  lastCompletedSet,
  reopenSession,
  workoutSummaryQuery,
  type SessionExercise,
} from '@/entities/workout';
import { resumeWithSet } from '@/features/adjust-target-sets';
import { resumeWithExercises } from '@/features/add-exercises';
import { undoFinalSet } from '@/features/complete-set';
import { restoreDraft } from '@/features/edit-set';
import { formatClock, formatVolume } from '@/shared/lib';
import { BigText, Button, Screen, showUndo, Txt } from '@/shared/ui';
import { ExercisePicker } from '@/widgets/exercise-picker';

export function WorkoutSummaryPage({ id }: { id: string }) {
  const router = useRouter();
  const { data: summary } = useQuery(workoutSummaryQuery(id));
  const { data: active } = useQuery(activeWorkoutQuery);
  const { data: cardio = [] } = useQuery(sessionCardioQuery(id));
  const [adding, setAdding] = useState(false);
  /** 이어서 하는 방법을 펼쳤는지 */
  const [resuming, setResuming] = useState(false);

  useEffect(() => {
    if (!adding) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setAdding(false);
      return true;
    });
    return () => sub.remove();
  }, [adding]);

  if (!summary) return <Screen>{null}</Screen>;

  // 마지막 세트를 완료해 저절로 끝났으면 그 세트를 되돌리고, 아니면 그대로 이어서 한다.
  const exercises = getWorkout(id)?.exercises ?? [];
  const last = lastCompletedSet(exercises);
  const lastOwner = exercises.find((e) => e.id === last?.sessionExerciseId);
  const endedBySet = !exercises.some(isRemaining) && lastOwner?.status === 'ACTIVE';

  const resume = () => {
    if (endedBySet) {
      const set = undoFinalSet(id);
      if (!set) return;
      restoreDraft(set);
    } else if (!reopenSession(id, Date.now())) {
      return;
    }
    router.replace('/workout');
  };

  const oneMore = (item: SessionExercise) => {
    const undo = resumeWithSet(id, item);
    if (!undo) return;
    router.replace('/workout');
    showUndo(`${item.exercise.name} ${item.sets.length + 1}세트로 늘림`, () => {
      if (undo()) router.replace({ pathname: '/summary/[id]', params: { id } });
    });
  };

  if (adding) {
    return (
      <Screen>
        <ExercisePicker
          title="종목 추가"
          excludeIds={exercises.filter((e) => e.status !== 'SWAPPED').map((e) => e.exerciseId)}
          onCancel={() => setAdding(false)}
          onDone={(exerciseIds) => {
            const undo = resumeWithExercises(id, exerciseIds);
            if (!undo) return setAdding(false);
            router.replace('/workout');
            showUndo(`종목 ${exerciseIds.length}개 추가함`, () => {
              if (undo()) router.replace({ pathname: '/summary/[id]', params: { id } });
            });
          }}
        />
      </Screen>
    );
  }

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
        {cardio.map((c) => (
          <View key={c.id} className="mt-4">
            <Txt className="text-muted">{CARDIO_KIND_LABELS[c.kind]}</Txt>
            <Txt className="text-lg font-semibold">{describeCardio(c)}</Txt>
          </View>
        ))}
        {summary.session.autoEnded ? (
          <Txt className="mt-4 text-muted">입력이 없어 마지막 세트를 완료한 시각으로 자동 종료했습니다.</Txt>
        ) : null}
      </View>
      <View className="gap-2 px-6">
        <Button label="확인" variant="solid" onPress={() => router.dismissTo('/')} />
        {active === null && resuming && endedBySet ? (
          <View className="-mx-3 items-start">
            <Button label={`${lastOwner.exercise.name} 한 세트 더`} onPress={() => oneMore(lastOwner)} />
            <Button label="종목 추가" onPress={() => setAdding(true)} />
            <Button label="마지막 세트 되돌리기" onPress={resume} />
          </View>
        ) : null}
        <View className="-mx-3 flex-row justify-between">
          <Button label="유산소 추가" onPress={() => router.push({ pathname: '/cardio', params: { sessionId: id } })} />
          {active === null ? <Button label={resuming && endedBySet ? '닫기' : '이어서 하기'} onPress={endedBySet ? () => setResuming(!resuming) : resume} /> : null}
        </View>
      </View>
    </Screen>
  );
}
