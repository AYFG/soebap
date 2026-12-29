import { useState } from 'react';
import { View } from 'react-native';

import type { Exercise } from '@/entities/exercise';
import { updateSet, type WorkoutSet } from '@/entities/workout-set';
import { Button, showUndo, Txt, ValuePicker } from '@/shared/ui';

import { REPS_FORMAT, weightFormat } from '../model/format';

type Props = {
  exercise: Exercise;
  set: WorkoutSet;
  /** 세트를 지우고 되돌리는 함수를 돌려준다. */
  onRemove: () => () => void;
  onClose: () => void;
  /** 고치거나 되돌린 뒤에 부른다. */
  onChange?: () => void;
};

const RPES = [null, 7, 8, 9, 10] as const;

/** 지난 세트 하나를 고치거나 지운다. 고르는 즉시 저장하고 되돌릴 수 있다. */
export function SetEditor({ exercise, set, onRemove, onClose, onChange }: Props) {
  const [picking, setPicking] = useState<'weightKg' | 'reps' | null>(null);
  const weight = weightFormat(exercise);

  const change = (values: Partial<Pick<WorkoutSet, 'weightKg' | 'reps' | 'rpe'>>) => {
    const save = (next: typeof values) => {
      updateSet(set.id, next);
      onChange?.();
    };
    save(values);
    setPicking(null);
    showUndo('세트 고침', () => save({ weightKg: set.weightKg, reps: set.reps, rpe: set.rpe }));
  };

  const remove = () => {
    showUndo('세트 지움', onRemove());
    onClose();
  };

  return (
    <View className="gap-2 border-t border-line px-6 pt-3">
      <View className="-mr-3 flex-row items-center justify-between">
        <Txt className="flex-1 font-semibold">{exercise.name}</Txt>
        <Button label="지우기" onPress={remove} />
        <Button label="닫기" onPress={onClose} />
      </View>
      {picking ? (
        <ValuePicker
          key={picking}
          label={picking === 'weightKg' ? '무게' : '횟수'}
          value={set[picking]}
          format={picking === 'weightKg' ? weight : REPS_FORMAT}
          onPick={(v) => change({ [picking]: v })}
          onClose={() => setPicking(null)}
        />
      ) : (
        <>
          <View className="flex-row gap-2">
            <Button label={`${weight.show(set.weightKg)}kg`} variant="line" className="min-h-[56px] flex-1" onPress={() => setPicking('weightKg')} />
            <Button label={`${set.reps}회`} variant="line" className="min-h-[56px] flex-1" onPress={() => setPicking('reps')} />
          </View>
          {set.isWarmup ? null : (
            <View className="flex-row gap-2">
              {RPES.map((rpe) => (
                <Button
                  key={rpe ?? 'none'}
                  label={rpe === null ? '없음' : String(rpe)}
                  accessibilityLabel={rpe === null ? 'RPE 없음' : `RPE ${rpe}`}
                  variant="line"
                  selected={set.rpe === rpe}
                  className="flex-1 px-0"
                  onPress={() => change({ rpe })}
                />
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}
