import { View } from 'react-native';

import type { SessionExercise } from '@/entities/workout';
import { Button, showUndo } from '@/shared/ui';

import { changeTargetSets, targetRange } from '../model/target-sets';

function change(item: SessionExercise, delta: 1 | -1): void {
  const result = changeTargetSets(item.id, delta);
  if (result) showUndo(`${item.exercise.name} ${result.targetSets}세트로 ${delta > 0 ? '늘림' : '줄임'}`, result.undo);
}

export const addTargetSet = (item: SessionExercise) => change(item, 1);

/** 오늘 할 세트 수를 하나씩 늘리거나 줄인다. */
export function TargetSets({ item, onColor }: { item: SessionExercise; onColor?: boolean }) {
  const { min, max } = targetRange(item);
  return (
    <View className="-mr-3 flex-row">
      <Button label="−" accessibilityLabel="세트 줄이기" onColor={onColor} disabled={item.targetSets <= min} onPress={() => change(item, -1)} />
      <Button label="+" accessibilityLabel="세트 늘리기" onColor={onColor} disabled={item.targetSets >= max} onPress={() => change(item, 1)} />
    </View>
  );
}
