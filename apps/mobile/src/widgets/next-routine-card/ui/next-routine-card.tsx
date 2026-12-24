import { useWindowDimensions, View } from 'react-native';

import type { Routine } from '@/entities/routine';
import { routineLetter } from '@/shared/lib';
import { BigText, Txt } from '@/shared/ui';

/** 고른 루틴의 글자와 종목 */
export function NextRoutineCard({ routine }: { routine: Routine }) {
  const { height } = useWindowDimensions();
  return (
    <View className="flex-1 justify-center px-6">
      <BigText max={Math.min(320, height * 0.36)}>{routineLetter(routine.position)}</BigText>
      <Txt className="mt-2 text-2xl font-semibold">{routine.name}</Txt>
      <Txt className="mt-1 leading-6 text-muted">{routine.exercises.map((e) => e.exercise.name).join(', ')}</Txt>
    </View>
  );
}
