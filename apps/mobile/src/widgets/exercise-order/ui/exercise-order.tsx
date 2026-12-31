import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactElement } from 'react';
import { Image, Pressable, View } from 'react-native';

import { exercisePicturesQuery } from '@/entities/exercise';
import { isRemaining, type ActiveWorkout, type SessionExercise } from '@/entities/workout';
import { addDoneSet } from '@/features/edit-past-workout';
import { doneSetLabels, SetChips } from '@/features/edit-set';
import { reorderExercises } from '@/features/reorder-exercises';
import { setExerciseSkipped } from '@/features/skip-exercise';
import { Button, DragList, showUndo, Txt } from '@/shared/ui';

import { describeGoal } from '../model/describe-goal';
import { PICTURES } from './pictures';

const PICTURE_SIZE = 161;

type Props = {
  active: ActiveWorkout;
  onSwap: (item: SessionExercise) => void;
  /** 맨 앞 종목에 워밍업을 더한다. 더할 수 없으면 뺀다. */
  onWarmup?: (item: SessionExercise) => void;
  /** 고치려고 고른 세트 */
  selectedSetId: string | null;
  onSelectSet: (id: string) => void;
  footer?: ReactElement;
};

const DONE_LABELS = { ACTIVE: '끝냄', SKIPPED: '건너뜀', SWAPPED: '바꿈' } as const;

const doneSets = (e: SessionExercise) => [...e.warmups, ...e.sets];

/** 남은 종목의 순서. 누르면 맨 앞으로 오고, 맨 앞 종목은 바꾸거나 건너뛸 수 있다. 한 세트가 있는 종목은 펼쳐서 세트를 고친다. */
export function ExerciseOrder({ active, onSwap, onWarmup, selectedSetId, onSelectSet, footer }: Props) {
  // 휴식 타이머가 화면을 다시 그려도 끌고 있는 목록은 그대로 둔다.
  const remaining = useMemo(() => active.exercises.filter(isRemaining), [active.exercises]);
  const { data: pictures } = useQuery(exercisePicturesQuery);
  const picture = pictures?.get(remaining[0]?.exerciseId ?? '');
  const done = active.exercises.filter((e) => !isRemaining(e) && (e.status === 'SKIPPED' || doneSets(e).length > 0));
  const [openId, setOpenId] = useState<string | null>(null);
  const toggle = (item: SessionExercise) => setOpenId(item.id === openId ? null : item.id);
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
                    onPress={() => toggle(item)}
                    className="min-h-[64px] flex-1 justify-center py-2 pl-6 active:opacity-60"
                  >
                    <Txt className="text-lg text-muted">
                      {item.exercise.name} · {DONE_LABELS[item.status]}
                    </Txt>
                    {open || sets.length === 0 ? null : (
                      <Txt className="mt-1 text-sm text-muted">{doneSetLabels(item).join(' · ')}</Txt>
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
          <RemainingRow
            item={item}
            first={index === 0}
            open={item.id === openId}
            onToggle={() => toggle(item)}
            onMoveFirst={() => reorder([item, ...remaining.filter((e) => e.id !== item.id)])}
          />
          {item.id === openId && doneSets(item).length > 0 ? (
            <View className="pb-2 pl-6">
              <SetChips exercise={item.exercise} sets={doneSets(item)} selectedId={selectedSetId} onSelect={onSelectSet} />
            </View>
          ) : null}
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

type RowProps = { item: SessionExercise; first: boolean; open: boolean; onToggle: () => void; onMoveFirst: () => void };

/**
 * 남은 종목의 이름과 목표. 끝낸 세트가 있으면 눌러서 펼친다.
 * 맨 앞이 아니면 이름은 맨 앞으로 옮기는 데 쓰므로, 세트가 적힌 줄만 펼친다.
 */
function RemainingRow({ item, first, open, onToggle, onMoveFirst }: RowProps) {
  const name = <Txt className={first ? 'text-2xl font-black' : 'text-lg'}>{item.exercise.name}</Txt>;
  const hasDone = doneSets(item).length > 0;
  const goal = <Txt className="mt-1 text-sm text-muted">{describeGoal(item, open && hasDone)}</Txt>;
  const toggle = {
    accessibilityRole: 'button',
    accessibilityHint: open ? '접습니다' : '한 세트를 고칩니다',
    accessibilityState: { expanded: open },
    onPress: onToggle,
  } as const;
  const moveFirst = { accessibilityRole: 'button', accessibilityHint: '맨 앞으로 옮깁니다', onPress: onMoveFirst } as const;

  if (hasDone && !first) {
    return (
      <View className="min-h-[64px] justify-center">
        <Pressable {...moveFirst} className="pl-6 pt-2 active:opacity-60">
          {name}
        </Pressable>
        <Pressable {...toggle} className="pb-2 pl-6 active:opacity-60">
          {goal}
        </Pressable>
      </View>
    );
  }
  return (
    // 끝낸 세트가 붙어 줄이 바뀌어도 구분선에 닿지 않게 한다.
    <Pressable {...(hasDone ? toggle : moveFirst)} className={`min-h-[64px] justify-center pl-6 active:opacity-60 ${hasDone ? 'py-2' : ''}`}>
      {name}
      {goal}
    </Pressable>
  );
}
