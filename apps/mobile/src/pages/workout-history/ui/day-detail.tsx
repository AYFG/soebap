import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { CARDIO_KIND_LABELS, describeCardio, type Cardio } from '@/entities/cardio';
import type { SessionExercise, Workout } from '@/entities/workout';
import type { WorkoutSet } from '@/entities/workout-set';
import { deleteWorkout } from '@/features/delete-workout';
import { formatClock, formatWeight } from '@/shared/lib';
import { Button, showUndo, Txt } from '@/shared/ui';

type Props = {
  workouts: (Workout & { letter: string })[];
  cardio: Cardio[];
  selectedSetId: string | null;
  onSelectSet: (id: string) => void;
};

export function DayDetail({ workouts, cardio, selectedSetId, onSelectSet }: Props) {
  const router = useRouter();
  return (
    <View className="gap-6 px-6">
      {workouts.map(({ session, exercises, letter }) => (
        <View key={session.id}>
          <View className="flex-row items-end justify-between">
            <Txt className="text-5xl font-black">{letter}</Txt>
            <Button
              label="운동 지우기"
              className="-mr-3"
              onPress={() => showUndo('운동 지움', deleteWorkout(session.id))}
            />
          </View>
          {session.startedAt !== null && session.endedAt !== null ? (
            <Txt className="text-muted">
              {formatClock((session.endedAt - session.startedAt) / 1000)}
              {session.autoEnded ? ' · 자동 종료' : ''}
            </Txt>
          ) : null}
          {exercises
            .filter((e) => e.sets.length + e.warmups.length > 0)
            .map((e) => (
              <ExerciseSets key={e.id} item={e} selectedSetId={selectedSetId} onSelectSet={onSelectSet} />
            ))}
        </View>
      ))}
      {cardio.map((c) => (
        <Pressable
          key={c.id}
          accessibilityRole="button"
          className="min-h-touch justify-center active:opacity-60"
          onPress={() => router.push({ pathname: '/cardio', params: { id: c.id } })}
        >
          <Txt className="text-lg font-semibold">{CARDIO_KIND_LABELS[c.kind]}</Txt>
          <Txt className="text-muted">{describeCardio(c)}</Txt>
        </Pressable>
      ))}
    </View>
  );
}

type SetsProps = { item: SessionExercise } & Pick<Props, 'selectedSetId' | 'onSelectSet'>;

function ExerciseSets({ item, selectedSetId, onSelectSet }: SetsProps) {
  const signed = item.exercise.equipment === 'BODYWEIGHT';
  const describe = (s: WorkoutSet) =>
    `${s.isWarmup ? '워밍업 ' : ''}${formatWeight(s.weightKg, signed)}×${s.reps}${s.rpe === null ? '' : ` @${s.rpe}`}`;
  return (
    <View className="mt-4">
      <Txt className="font-semibold">{item.exercise.name}</Txt>
      <View className="-mx-1 mt-1 flex-row flex-wrap">
        {[...item.warmups, ...item.sets].map((s) => (
          <View key={s.id} className="p-1">
            <Button
              label={describe(s)}
              accessibilityLabel={`${item.exercise.name} ${s.weightKg}kg ${s.reps}회${s.rpe === null ? '' : `, RPE ${s.rpe}`}, 고치기`}
              variant="line"
              selected={s.id === selectedSetId}
              onPress={() => onSelectSet(s.id)}
            />
          </View>
        ))}
      </View>
    </View>
  );
}
