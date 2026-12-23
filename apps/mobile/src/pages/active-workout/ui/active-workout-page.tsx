import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { getBodyWeightAverage } from '@/entities/body-weight';
import {
  activeWorkoutQuery,
  currentExercise,
  type ActiveWorkout,
  type SessionExercise,
} from '@/entities/workout';
import { addExercises } from '@/features/add-exercises';
import { useRestPhase } from '@/features/control-rest-timer';
import { finishWorkout } from '@/features/finish-workout';
import { confirmOrder } from '@/features/reorder-exercises';
import { swapExercise } from '@/features/swap-exercise';
import { formatClock } from '@/shared/lib';
import { Button, Header, Screen, showUndo, Txt } from '@/shared/ui';
import { ExerciseCard, RestView } from '@/widgets/exercise-card';
import { ExerciseOrder } from '@/widgets/exercise-order';
import { ExercisePicker } from '@/widgets/exercise-picker';
import { WorkoutTimerBar } from '@/widgets/workout-timer-bar';

type Overlay = { kind: 'ORDER' } | { kind: 'ADD' } | { kind: 'SWAP'; item: SessionExercise } | null;

export function ActiveWorkoutPage() {
  const router = useRouter();
  const { data: active } = useQuery(activeWorkoutQuery);
  if (!active) {
    // 운동을 끝내면 요약이나 홈으로 옮겨 가는 동안 잠깐 보인다. 여기서 이동하면 그 이동과 부딪힌다.
    return (
      <Screen>
        <Header onBack={() => router.dismissTo('/')} />
      </Screen>
    );
  }
  return <ActiveWorkoutView active={active} />;
}

function ActiveWorkoutView({ active }: { active: ActiveWorkout }) {
  const router = useRouter();
  const [overlay, setOverlay] = useState<Overlay>(null);
  const { session, state } = active;
  const startedAt = session.startedAt ?? state.lastInputAt;
  const rest = useRestPhase(state);
  const current = currentExercise(active.exercises);
  const closeOverlay = useCallback(() => setOverlay((o) => (o && o.kind !== 'ORDER' && state.ordered ? { kind: 'ORDER' } : null)), [state.ordered]);

  useEffect(() => {
    if (!overlay) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeOverlay();
      return true;
    });
    return () => sub.remove();
  }, [overlay, closeOverlay]);

  const showSummary = (id: string) => router.replace({ pathname: '/summary/[id]', params: { id } });

  const finish = () => {
    const result = finishWorkout();
    if (!result) return;
    if (result.kept) return showSummary(result.sessionId);
    router.replace('/');
    showUndo('기록한 세트가 없어 운동을 지웠습니다', () => {
      if (result.undo()) router.push('/workout');
    });
  };

  const excludeIds = active.exercises.filter((e) => e.status !== 'SWAPPED').map((e) => e.exerciseId);

  if (overlay?.kind === 'SWAP') {
    const { item } = overlay;
    return (
      <Screen>
        <ExercisePicker
          title={`${item.exercise.name} 바꾸기`}
          single
          excludeIds={excludeIds}
          onCancel={closeOverlay}
          onDone={([exerciseId]) => {
            if (exerciseId) showUndo(`${item.exercise.name} 바꿈`, swapExercise(item, exerciseId));
            setOverlay(null);
          }}
        />
      </Screen>
    );
  }

  if (overlay?.kind === 'ADD') {
    return (
      <Screen>
        <ExercisePicker
          title="종목 추가"
          excludeIds={excludeIds}
          onCancel={closeOverlay}
          onDone={(exerciseIds) => {
            showUndo(`종목 ${exerciseIds.length}개 추가함`, addExercises(session.id, exerciseIds));
            closeOverlay();
          }}
        />
      </Screen>
    );
  }

  const order = (
    <ExerciseOrder
      active={active}
      onSwap={(item) => setOverlay({ kind: 'SWAP', item })}
      footer={
        <View className="items-start px-3 pt-4">
          <Button label="종목 추가" onPress={() => setOverlay({ kind: 'ADD' })} />
          <Button label="운동 끝내기" onPress={finish} />
        </View>
      }
    />
  );

  if (!state.ordered) {
    return (
      <Screen>
        <WorkoutTimerBar title="순서" startedAt={startedAt} />
        {order}
        <View className="px-6 pt-2">
          <Button label="시작" variant="solid" disabled={!current} onPress={() => confirmOrder(session.id)} />
        </View>
      </Screen>
    );
  }

  if (overlay?.kind === 'ORDER' || !current) {
    return (
      <Screen>
        <WorkoutTimerBar title={current ? '남은 종목' : '남은 종목 없음'} startedAt={startedAt} />
        {rest.kind === 'RESTING' ? <Txt className="px-6 pb-2 text-muted">휴식 {formatClock(rest.remainingSeconds)} 남음</Txt> : null}
        {order}
        <View className="px-6 pt-2">
          {current ? (
            <Button label="돌아가기" variant="solid" onPress={closeOverlay} />
          ) : (
            <Button label="운동 끝" variant="solid" onPress={finish} />
          )}
        </View>
      </Screen>
    );
  }

  const done = rest.kind === 'DONE';
  return (
    <Screen className={done ? 'bg-rest-done' : 'bg-background'}>
      <WorkoutTimerBar
        title={current.exercise.name}
        startedAt={startedAt}
        onColor={done}
        onPressTitle={() => setOverlay({ kind: 'ORDER' })}
      />
      {rest.kind === 'RESTING' ? (
        <RestView
          active={active}
          item={current}
          remainingSeconds={rest.remainingSeconds}
          remainingRatio={rest.remainingRatio}
        />
      ) : (
        <ExerciseCard
          active={active}
          item={current}
          bodyWeightAvgKg={getBodyWeightAverage(session.date)}
          onColor={done}
          onFinished={showSummary}
        />
      )}
    </Screen>
  );
}
