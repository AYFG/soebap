import { useQuery } from '@tanstack/react-query';
import { useMemo, type ReactElement } from 'react';
import { Image, Pressable, View } from 'react-native';

import { exercisePicturesQuery } from '@/entities/exercise';
import { isRemaining, type ActiveWorkout, type SessionExercise } from '@/entities/workout';
import { reorderExercises } from '@/features/reorder-exercises';
import { setExerciseSkipped } from '@/features/skip-exercise';
import { Button, DragList, showUndo, Txt } from '@/shared/ui';

import { PICTURES } from './pictures';

const PICTURE_SIZE = 161;

type Props = {
  active: ActiveWorkout;
  onSwap: (item: SessionExercise) => void;
  /** 맨 앞 종목에 워밍업을 더한다. 더할 수 없으면 뺀다. */
  onWarmup?: (item: SessionExercise) => void;
  footer?: ReactElement;
};

/** 남은 종목의 순서. 누르면 맨 앞으로 오고, 맨 앞 종목은 바꾸거나 건너뛸 수 있다. */
export function ExerciseOrder({ active, onSwap, onWarmup, footer }: Props) {
  // 휴식 타이머가 화면을 다시 그려도 끌고 있는 목록은 그대로 둔다.
  const remaining = useMemo(() => active.exercises.filter(isRemaining), [active.exercises]);
  const { data: pictures } = useQuery(exercisePicturesQuery);
  const picture = pictures?.get(remaining[0]?.exerciseId ?? '');
  const skipped = active.exercises.filter((e) => e.status === 'SKIPPED');
  const reorder = (items: SessionExercise[]) =>
    reorderExercises(
      active.session.id,
      items.map((e) => e.id),
    );

  const skip = (item: SessionExercise) => {
    setExerciseSkipped(item, true);
    showUndo(`${item.exercise.name} 건너뜀`, () => setExerciseSkipped(item, false));
  };

  return (
    <DragList
      items={remaining}
      onReorder={reorder}
      footer={
        <View>
          {skipped.map((item) => (
            <View key={item.id} className="min-h-[56px] flex-row items-center justify-between border-b border-line pl-6 pr-3">
              <Txt className="flex-1 text-muted">{item.exercise.name} · 건너뜀</Txt>
              <Button label="다시 하기" onPress={() => setExerciseSkipped(item, false)} />
            </View>
          ))}
          {footer}
        </View>
      }
      renderItem={(item, index) => (
        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="맨 앞으로 옮깁니다"
            onPress={() => reorder([item, ...remaining.filter((e) => e.id !== item.id)])}
            className="min-h-[64px] justify-center pl-6 active:opacity-60"
          >
            <Txt className={index === 0 ? 'text-2xl font-black' : 'text-lg'}>{item.exercise.name}</Txt>
            <Txt className="mt-1 text-sm text-muted">
              {item.sets.length > 0 ? `${item.sets.length} / ` : ''}
              {item.targetSets}세트 · {item.minReps}–{item.maxReps}회
            </Txt>
          </Pressable>
          {index === 0 && picture ? (
            <Image source={PICTURES[picture]} fadeDuration={0} style={{ width: PICTURE_SIZE, height: PICTURE_SIZE, marginLeft: 24 }} />
          ) : null}
          {index === 0 ? (
            <View className="flex-row pl-3">
              <Button label="바꾸기" onPress={() => onSwap(item)} />
              <Button label="건너뛰기" onPress={() => skip(item)} />
              {onWarmup ? <Button label="워밍업 추가" onPress={() => onWarmup(item)} /> : null}
            </View>
          ) : null}
        </View>
      )}
    />
  );
}
