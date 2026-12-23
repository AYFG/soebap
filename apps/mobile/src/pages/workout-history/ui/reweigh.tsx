import { useState } from 'react';
import { View } from 'react-native';

import type { Exercise } from '@/entities/exercise';
import type { WorkoutSet } from '@/entities/workout-set';
import { weightFormat } from '@/features/edit-set';
import { formatWeight } from '@/shared/lib';
import { Txt, ValuePicker } from '@/shared/ui';

type Props = {
  exercise: Exercise;
  /** 무게를 다시 적을 세트 */
  sets: readonly WorkoutSet[];
  onDone: (weights: Record<string, number>) => void;
  onCancel: () => void;
};

/** 맨몸 종목의 보조 무게(음수)는 다른 종목에 쓸 수 없으므로 세트마다 다시 적게 한다. */
export function Reweigh({ exercise, sets, onDone, onCancel }: Props) {
  const [weights, setWeights] = useState<Record<string, number>>({});
  const index = Object.keys(weights).length;
  const set = sets[index];
  if (!set) return null;
  return (
    <View className="gap-2 border-t border-line px-6 pt-3">
      <Txt className="font-semibold">
        {exercise.name}의 무게{sets.length > 1 ? ` ${index + 1} / ${sets.length}` : ''}
      </Txt>
      <Txt accessibilityLiveRegion="polite" className="text-muted">
        {`${formatWeight(set.weightKg, true)}kg × ${set.reps}회의 무게를 다시 적으세요. 닫으면 종목을 바꾸지 않습니다.`}
      </Txt>
      <ValuePicker
        key={set.id}
        label="무게"
        value={0}
        typing
        format={weightFormat(exercise)}
        onPick={(kg) => {
          const next = { ...weights, [set.id]: kg };
          if (index + 1 === sets.length) onDone(next);
          else setWeights(next);
        }}
        onClose={onCancel}
      />
    </View>
  );
}
