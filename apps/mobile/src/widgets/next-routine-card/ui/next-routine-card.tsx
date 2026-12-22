import { ScrollView, useWindowDimensions, View } from 'react-native';

import type { Routine } from '@/entities/routine';
import { routineLetter } from '@/shared/lib';
import { BigText, Button, Txt } from '@/shared/ui';

type Props = {
  routines: Routine[];
  /** 전체 루틴에서의 자리. 글자는 여기서 정한다. */
  letterOf: (id: string) => number;
  selectedId: string;
  onSelect: (id: string) => void;
};

/** 고른 루틴의 글자와 종목. 처음에는 다음 차례가 골라져 있다. */
export function NextRoutineCard({ routines, letterOf, selectedId, onSelect }: Props) {
  const { height } = useWindowDimensions();
  const routine = routines.find((r) => r.id === selectedId);
  if (!routine) return null;
  return (
    <View className="flex-1 justify-between px-6">
      <View className="flex-1 justify-center">
        <BigText max={Math.min(320, height * 0.36)}>{routineLetter(letterOf(routine.id))}</BigText>
        <Txt className="mt-2 text-2xl font-semibold">{routine.name}</Txt>
        <Txt className="mt-1 leading-6 text-muted">{routine.exercises.map((e) => e.exercise.name).join(', ')}</Txt>
      </View>
      {routines.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3 flex-grow-0">
          {routines.map((r) => (
            <Button
              key={r.id}
              label={routineLetter(letterOf(r.id))}
              accessibilityLabel={`루틴 ${routineLetter(letterOf(r.id))}, ${r.name}`}
              selected={r.id === selectedId}
              onPress={() => onSelect(r.id)}
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}
