import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactElement } from 'react';
import { Image, Pressable, View } from 'react-native';

import { exercisePicturesQuery } from '@/entities/exercise';
import { isRemaining, type ActiveWorkout, type SessionExercise } from '@/entities/workout';
import { addDoneSet } from '@/features/edit-past-workout';
import { SetChips, setLabel } from '@/features/edit-set';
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
  /** 고치려고 고른 끝낸 세트 */
  selectedSetId: string | null;
  onSelectSet: (id: string) => void;
  footer?: ReactElement;
};

const DONE_LABELS = { ACTIVE: '끝냄', SKIPPED: '건너뜀', SWAPPED: '바꿈' } as const;

const doneSets = (e: SessionExercise) => [...e.warmups, ...e.sets];

/** 남은 종목의 순서. 누르면 맨 앞으로 오고, 맨 앞 종목은 바꾸거나 건너뛸 수 있다. 그 아래에서 끝낸 종목의 세트를 고친다. */
export function ExerciseOrder({ active, onSwap, onWarmup, selectedSetId, onSelectSet, footer }: Props) {
  // 휴식 타이머가 화면을 다시 그려도 끌고 있는 목록은 그대로 둔다.
  const remaining = useMemo(() => active.exercises.filter(isRemaining), [active.exercises]);
  const { data: pictures } = useQuery(exercisePicturesQuery);
  const picture = pictures?.get(remaining[0]?.exerciseId ?? '');
  const done = active.exercises.filter((e) => !isRemaining(e) && (e.status === 'SKIPPED' || doneSets(e).length > 0));
  const [openId, setOpenId] = useState<string | null>(null);
  const reorder = (items: SessionExercise[]) =>
    reorderExercises(
      active.session.id,
      items.map((e) => e.id),
    );

  const skip = (item: SessionExercise) => {
    setExerciseSkipped(item, true);
    showUndo(`${item.exercise.name} 건너뜀`, () => setExerciseSkipped(item, false));
  };

  const addSet = (item: SessionExercise) => {
    const { setId, undo } = addDoneSet(active.session, item);
    onSelectSet(setId);
    showUndo('세트 추가함', undo);
  };

  return (
    <DragList
      items={remaining}
      onReorder={reorder}
      footer={
        <View>
          {done.map((item) => {
            const sets = doneSets(item);
            const open = item.id === openId && sets.length > 0;
            return (
              <View key={item.id} className="border-b border-line">
                <View className="flex-row items-center pr-3">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityHint={open ? '접습니다' : '한 세트를 고칩니다'}
                    accessibilityState={{ expanded: open }}
                    disabled={sets.length === 0}
                    onPress={() => setOpenId(open ? null : item.id)}
                    className="min-h-[64px] flex-1 justify-center py-2 pl-6 active:opacity-60"
                  >
                    <Txt className="text-lg text-muted">
                      {item.exercise.name} · {DONE_LABELS[item.status]}
                    </Txt>
                    {open || sets.length === 0 ? null : (
                      <Txt className="mt-1 text-sm text-muted">{sets.map((s) => setLabel(item.exercise, s)).join(' · ')}</Txt>
                    )}
                  </Pressable>
                  {item.status === 'SKIPPED' ? <Button label="다시 하기" onPress={() => setExerciseSkipped(item, false)} /> : null}
                </View>
                {open ? (
                  <View className="px-6 pb-2">
                    <SetChips exercise={item.exercise} sets={sets} selectedId={selectedSetId} onSelect={onSelectSet} />
                    <Button label="+ 세트" accessibilityLabel={`${item.exercise.name} 세트 추가`} className="-ml-3 self-start" onPress={() => addSet(item)} />
                  </View>
                ) : null}
              </View>
            );
          })}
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
