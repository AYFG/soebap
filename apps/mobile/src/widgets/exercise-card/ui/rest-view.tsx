import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { isRemaining, type ActiveWorkout, type SessionExercise } from '@/entities/workout';
import { exerciseHistoryQuery } from '@/entities/workout-set';
import { addTargetSet, TargetSets } from '@/features/adjust-target-sets';
import { undoSet } from '@/features/complete-set';
import { adjustRestTimer, endRest } from '@/features/control-rest-timer';
import { restoreDraft, useSetDraft } from '@/features/edit-set';
import { formatClock } from '@/shared/lib';
import { BigText, Button, Txt, useBigFontSize } from '@/shared/ui';

import { describeSet, planSet } from '../model/plan-set';

type Props = {
  active: ActiveWorkout;
  /** 휴식 뒤에 할 종목 */
  item: SessionExercise;
  remainingSeconds: number;
  remainingRatio: number;
};

const MAX_FONT = 190;
/** 글자 상자에서 숫자가 차지하는 세로 범위. 글꼴의 위아래 여백을 뺀 비율이다. */
const DIGIT_BOTTOM = 0.13;
const DIGIT_HEIGHT = 0.72;

export function RestView({ active, item, remainingSeconds, remainingRatio }: Props) {
  const { data: history } = useQuery(exerciseHistoryQuery(item.exerciseId, active.session.id));
  const drafts = useSetDraft((s) => s.drafts);
  const plan = history && planSet(active, item, history, drafts);
  /** 방금 목표 세트를 모두 채운 종목. 한 세트 더 하면 이어서 한다. */
  const finished = active.exercises.find((e) => e.status === 'ACTIVE' && e.id !== item.id && e.sets.some((s) => s.id === active.state.restSetId) && !isRemaining(e));
  const clock = formatClock(remainingSeconds);
  const size = useBigFontSize(clock, MAX_FONT);
  const lineHeight = Math.round(size * 1.02);

  const steady = useSteadyCenter();

  const undo = () => {
    const set = undoSet();
    if (set) restoreDraft(set);
  };

  return (
    <View className="flex-1 px-6">
      <Txt className="text-muted">휴식</Txt>
      <View className="flex-1" onLayout={steady.onBox}>
        <View onLayout={steady.onContent} style={{ marginTop: steady.top }}>
          {/* 회색 숫자 위에 아래쪽부터 남은 비율만큼만 흰 숫자를 겹친다. 위에서부터 비워져 보인다. */}
          <View style={{ height: lineHeight }} accessible accessibilityRole="timer" accessibilityLabel={`휴식 ${clock} 남음`}>
            <BigText max={MAX_FONT} className="text-elapsed">
              {clock}
            </BigText>
            <View
              pointerEvents="none"
              style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: lineHeight * (DIGIT_BOTTOM + DIGIT_HEIGHT * remainingRatio), overflow: 'hidden' }}
            >
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
                <BigText max={MAX_FONT}>{clock}</BigText>
              </View>
            </View>
          </View>
          <View className="mt-6">
            <Txt className="text-muted">다음</Txt>
            <Txt className="text-xl font-semibold">{plan ? describeSet(item, plan) : item.exercise.name}</Txt>
            {plan ? (
              <View className="min-h-[48px] flex-row items-center justify-between">
                <Txt className="flex-1 text-muted">
                  {plan.isWarmup ? '워밍업 ' : ''}
                  {plan.index + 1} / {plan.total} 세트
                </Txt>
                {plan.isWarmup ? null : <TargetSets item={item} />}
              </View>
            ) : null}
            {finished ? <Button label={`${finished.exercise.name} 한 세트 더`} className="-ml-3 self-start" onPress={() => addTargetSet(finished)} /> : null}
          </View>
        </View>
      </View>
      <View className="gap-2">
        <View className="flex-row gap-2">
          <Button label="−15초" variant="line" className="min-h-[56px] flex-1" onPress={() => adjustRestTimer(-15)} />
          <Button label="+15초" variant="line" className="min-h-[56px] flex-1" onPress={() => adjustRestTimer(15)} />
        </View>
        <View className="-mx-3 flex-row justify-between">
          <Button label="방금 세트 되돌리기" onPress={undo} />
          <Button label="휴식 끝내기" onPress={() => endRest()} />
        </View>
      </View>
    </View>
  );
}

const heightOf = (e: LayoutChangeEvent) => e.nativeEvent.layout.height;

/**
 * 가운데에 두되, 아래에 되돌리기 줄이 생겨 자리가 줄어도 움직이지 않게 한다.
 * 움직이면 −/+ 를 이어 누를 때 빗나간다. 내용이 넘칠 때만 위로 올린다.
 */
function useSteadyCenter() {
  const [{ box, tallest, content }, setHeights] = useState({ box: 0, tallest: 0, content: 0 });
  return {
    onBox: (e: LayoutChangeEvent) => {
      const height = heightOf(e);
      setHeights((h) => ({ ...h, box: height, tallest: Math.max(h.tallest, height) }));
    },
    onContent: (e: LayoutChangeEvent) => {
      const height = heightOf(e);
      setHeights((h) => ({ ...h, content: height }));
    },
    top: Math.max(0, Math.min((tallest - content) / 2, box - content)),
  };
}
