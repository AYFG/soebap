import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { setRoutineExerciseDeleted, updateRoutineExercise, type RoutineExercise } from '@/entities/routine';
import { formatClock } from '@/shared/lib';
import { Button, showUndo, Stepper, Txt } from '@/shared/ui';

/** 루틴에 든 종목 하나. 누르면 고칠 값이 펼쳐진다. 휴식과 증량 단위, 바 무게는 종목 화면에서 고친다. */
export function RoutineExerciseEditor({ item }: { item: RoutineExercise }) {
  const [open, setOpen] = useState(false);
  const { exercise } = item;

  const remove = () => {
    setRoutineExerciseDeleted(item, true);
    showUndo(`${exercise.name} 뺌`, () => setRoutineExerciseDeleted(item, false));
  };

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        className="min-h-[64px] justify-center pl-6 active:opacity-60"
      >
        <Txt className="text-lg font-semibold">{exercise.name}</Txt>
        <Txt className="text-sm text-muted">
          {item.targetSets}세트 · {item.minReps}–{item.maxReps}회 · 휴식 {formatClock(exercise.restSeconds)}
        </Txt>
      </Pressable>
      {open ? (
        <View className="pb-3 pl-6">
          <Stepper label="세트" value={item.targetSets} step={1} min={1} max={20} onChange={(targetSets) => updateRoutineExercise(item.id, { targetSets })} />
          <Stepper label="최소 횟수" value={item.minReps} step={1} min={1} max={item.maxReps} onChange={(minReps) => updateRoutineExercise(item.id, { minReps })} />
          <Stepper label="최대 횟수" value={item.maxReps} step={1} min={item.minReps} max={100} onChange={(maxReps) => updateRoutineExercise(item.id, { maxReps })} />
          <View className="items-start">
            <Button label="루틴에서 빼기" className="-ml-3" onPress={remove} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
