import { View } from 'react-native';

import type { Exercise } from '@/entities/exercise';
import type { WorkoutSet } from '@/entities/workout-set';
import { formatWeight } from '@/shared/lib';
import { Button } from '@/shared/ui';

type Props = {
  exercise: Exercise;
  sets: readonly WorkoutSet[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

/** 60×10 @8 */
export const setLabel = (exercise: Pick<Exercise, 'equipment'>, s: WorkoutSet) =>
  `${s.isWarmup ? '워밍업 ' : ''}${formatWeight(s.weightKg, exercise.equipment === 'BODYWEIGHT')}×${s.reps}${s.rpe === null ? '' : ` @${s.rpe}`}`;

/** 한 세트들. 누르면 고칠 세트를 고른다. */
export function SetChips({ exercise, sets, selectedId, onSelect }: Props) {
  return (
    <View className="-mx-1 mt-1 flex-row flex-wrap">
      {sets.map((s) => (
        <View key={s.id} className="p-1">
          <Button
            label={setLabel(exercise, s)}
            accessibilityLabel={`${exercise.name} ${s.weightKg}kg ${s.reps}회${s.rpe === null ? '' : `, RPE ${s.rpe}`}, 고치기`}
            variant="line"
            selected={s.id === selectedId}
            onPress={() => onSelect(s.id)}
          />
        </View>
      ))}
    </View>
  );
}
