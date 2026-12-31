import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';

import { getBodyWeightAverage } from '@/entities/body-weight';
import { CARDIO_KIND_LABELS, describeCardio, sessionCardioQuery } from '@/entities/cardio';
import {
  activeWorkoutQuery,
  currentExercise,
  touchState,
  type ActiveWorkout,
  type SessionExercise,
} from '@/entities/workout';
import { exerciseHistoryQuery } from '@/entities/workout-set';
import { addExercises } from '@/features/add-exercises';
import { useRestPhase } from '@/features/control-rest-timer';
import { finishWorkout } from '@/features/finish-workout';
import { removeDoneSet } from '@/features/edit-past-workout';
import { dropDrafts, SetEditor } from '@/features/edit-set';
import { confirmOrder } from '@/features/reorder-exercises';
import { swapExercise } from '@/features/swap-exercise';
import { LAYOUT } from '@/shared/config';
import { formatClock } from '@/shared/lib';
import { Button, Header, Screen, showUndo, Txt } from '@/shared/ui';
import { ExerciseCard, planSet, RestView } from '@/widgets/exercise-card';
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
  /** 순서 화면에서 고치고 있는 세트 */
  const [setId, setSetId] = useState<string | null>(null);
  const { session, state } = active;
  const { data: cardio = [] } = useQuery(sessionCardioQuery(session.id));
  const startedAt = session.startedAt ?? state.lastInputAt;
  const rest = useRestPhase(state);
  const current = currentExercise(active.exercises);
  const { data: history } = useQuery({ ...exerciseHistoryQuery(current?.exerciseId ?? '', session.id), enabled: !!current });
  const started = state.ordered || !LAYOUT.orderBeforeStart;
  const closeOverlay = useCallback(() => setOverlay((o) => (o && o.kind !== 'ORDER' && started ? { kind: 'ORDER' } : null)), [started]);
  const ordering = overlay ? overlay.kind === 'ORDER' : !current;
  const edited = (ordering ? active.exercises : [])
    .flatMap((item) => [...item.warmups, ...item.sets].map((set) => ({ item, set })))
    .find(({ set }) => set.id === setId);
  const editing = !!edited;

  useEffect(() => {
    if (!overlay && !editing) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (editing) setSetId(null);
      else closeOverlay();
      return true;
    });
    return () => sub.remove();
  }, [overlay, editing, closeOverlay]);

  const showSummary = (id: string) => router.replace({ pathname: '/summary/[id]', params: { id } });

  const finish = () => {
    const result = finishWorkout();
    if (!result) return;
    if (result.kept) return showSummary(result.sessionId);
    router.replace('/');
    showUndo(`기록한 세트가 없어 운동을 지웠습니다${cardio.length > 0 ? '. 유산소는 남습니다' : ''}`, () => {
      if (result.undo()) router.push('/workout');
    });
  };

  const openOrder = () => {
    setSetId(null);
    setOverlay({ kind: 'ORDER' });
  };

  const openCardio = () => {
    touchState(session.id);
    router.push({ pathname: '/cardio', params: { sessionId: session.id } });
  };

  const next = current && history && planSet(active, current, history);
  // 워밍업은 첫 본 세트 앞에만 둔다.
  const canWarmUp = !!next && !next.isWarmup && next.index === 0;
  const addWarmup = (item: SessionExercise) => {
    touchState(session.id, undefined, { warmupCounts: { ...state.warmupCounts, [item.id]: item.warmups.length + 1 } });
    setOverlay(null);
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
      onWarmup={canWarmUp ? addWarmup : undefined}
      selectedSetId={setId}
      onSelectSet={setSetId}
      footer={
        <View>
          {cardio.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityHint="유산소를 고치거나 지웁니다"
              className="min-h-[64px] justify-center border-b border-line px-6 active:opacity-60"
              onPress={() => router.push({ pathname: '/cardio', params: { id: c.id } })}
            >
              <Txt className="text-lg">{CARDIO_KIND_LABELS[c.kind]}</Txt>
              <Txt className="mt-1 text-sm text-muted">{describeCardio(c)}</Txt>
            </Pressable>
          ))}
          <View className="items-start px-3 pt-4">
            <Button label="종목 추가" onPress={() => setOverlay({ kind: 'ADD' })} />
            <Button label="유산소 추가" onPress={openCardio} />
          </View>
        </View>
      }
    />
  );

  if (!started && current) {
    return (
      <Screen>
        <WorkoutTimerBar title="순서" startedAt={startedAt} />
        {order}
        <View className="px-6 pt-2">
          <Button label="시작" variant="solid" onPress={() => confirmOrder(session.id)} />
        </View>
      </Screen>
    );
  }

  if (ordering || !current) {
    return (
      <Screen>
        <WorkoutTimerBar title={current ? '순서' : '남은 종목 없음'} startedAt={startedAt} />
        {rest.kind === 'RESTING' ? <Txt className="px-6 pb-2 text-muted">휴식 {formatClock(rest.remainingSeconds)} 남음</Txt> : null}
        {order}
        {edited ? (
          <SetEditor
            key={edited.set.id}
            exercise={edited.item.exercise}
            set={edited.set}
            onChange={() => touchState(session.id)}
            onRemove={() => {
              dropDrafts(edited.set);
              return removeDoneSet(edited.item, edited.set);
            }}
            onClose={() => setSetId(null)}
          />
        ) : (
          <View className="px-6 pt-2">
            {current ? (
              <Button label="돌아가기" variant="solid" onPress={closeOverlay} />
            ) : (
              <Button label="운동 끝내기" variant="solid" onPress={finish} />
            )}
          </View>
        )}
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
        action={
          <>
            {LAYOUT.cardioDuringWorkout ? (
              <Button label="유산소" accessibilityLabel="유산소 추가" onColor={done} onPress={openCardio} />
            ) : (
              <Button label="순서" onColor={done} onPress={openOrder} />
            )}
            <Button label="끝내기" accessibilityLabel="운동 끝내기" onColor={done} onPress={finish} />
          </>
        }
        onPressTitle={LAYOUT.cardioDuringWorkout ? openOrder : undefined}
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
