import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { CARDIO_KIND_LABELS, describeCardio, type Cardio } from '@/entities/cardio';
import type { SessionExercise, Workout, WorkoutSession } from '@/entities/workout';
import type { WorkoutSet } from '@/entities/workout-set';
import { deleteWorkout } from '@/features/delete-workout';
import { addPastSet, removePastExercise } from '@/features/edit-past-workout';
import { formatClock, formatWeight } from '@/shared/lib';
import { Button, showUndo, Txt } from '@/shared/ui';

type Props = {
  workouts: (Workout & { letter: string })[];
  cardio: Cardio[];
  selectedSetId: string | null;
  onSelectSet: (id: string) => void;
  /** 종목을 고르는 화면을 연다. swap 이 있으면 그 종목을 바꾼다. */
  onPickExercise: (session: WorkoutSession, swap?: SessionExercise) => void;
};

const hasSets = (e: SessionExercise) => e.sets.length + e.warmups.length > 0;

const remove = (id: string) => showUndo('운동 지움', deleteWorkout(id));

export function DayDetail({ workouts, cardio, selectedSetId, onSelectSet, onPickExercise }: Props) {
  const router = useRouter();
  return (
    <View className="gap-6 px-6">
      {workouts.map(({ session, exercises, letter }) => (
        <View key={session.id}>
          <View className="flex-row items-end justify-between">
            <Txt className="text-5xl font-black">{letter}</Txt>
            {exercises.some(hasSets) ? <Button label="운동 지우기" className="-mr-3" onPress={() => remove(session.id)} /> : null}
          </View>
          {session.startedAt !== null && session.endedAt !== null ? (
            <Txt className="text-muted">
              {formatClock((session.endedAt - session.startedAt) / 1000)}
              {session.autoEnded ? ' · 자동 종료' : ''}
            </Txt>
          ) : null}
          {exercises.filter(hasSets).map((e) => (
            <ExerciseSets
              key={e.id}
              session={session}
              item={e}
              selectedSetId={selectedSetId}
              onSelectSet={onSelectSet}
              onPickExercise={onPickExercise}
            />
          ))}
          {exercises.some(hasSets) ? null : <Txt className="mt-4">남은 세트가 없습니다. 운동도 지울까요?</Txt>}
          <View className="-ml-3 mt-2 flex-row">
            {exercises.some(hasSets) ? null : <Button label="운동 지우기" onPress={() => remove(session.id)} />}
            <Button label="종목 추가" onPress={() => onPickExercise(session)} />
          </View>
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

type SetsProps = { session: WorkoutSession; item: SessionExercise } & Pick<Props, 'selectedSetId' | 'onSelectSet' | 'onPickExercise'>;

function ExerciseSets({ session, item, selectedSetId, onSelectSet, onPickExercise }: SetsProps) {
  const [editing, setEditing] = useState(false);
  const { name } = item.exercise;
  const add = (isWarmup: boolean) => {
    const { setId, undo } = addPastSet(session, item, isWarmup);
    onSelectSet(setId);
    showUndo(isWarmup ? '워밍업 추가함' : '세트 추가함', undo);
  };
  const signed = item.exercise.equipment === 'BODYWEIGHT';
  const describe = (s: WorkoutSet) =>
    `${s.isWarmup ? '워밍업 ' : ''}${formatWeight(s.weightKg, signed)}×${s.reps}${s.rpe === null ? '' : ` @${s.rpe}`}`;
  return (
    <View className="mt-4">
      <View className="-mr-3 flex-row items-center justify-between">
        <Txt className="flex-1 font-semibold">{name}</Txt>
        <Button
          label={editing ? '닫기' : '고치기'}
          accessibilityLabel={`${name} ${editing ? '고치기 닫기' : '고치기'}`}
          onPress={() => setEditing(!editing)}
        />
      </View>
      <View className="-mx-1 mt-1 flex-row flex-wrap">
        {[...item.warmups, ...item.sets].map((s) => (
          <View key={s.id} className="p-1">
            <Button
              label={describe(s)}
              accessibilityLabel={`${name} ${s.weightKg}kg ${s.reps}회${s.rpe === null ? '' : `, RPE ${s.rpe}`}, 고치기`}
              variant="line"
              selected={s.id === selectedSetId}
              onPress={() => onSelectSet(s.id)}
            />
          </View>
        ))}
        <View className="p-1">
          <Button label="+ 세트" accessibilityLabel={`${name} 세트 추가`} onPress={() => add(false)} />
        </View>
      </View>
      {editing ? (
        <View className="-ml-3 flex-row flex-wrap">
          <Button label="워밍업 추가" onPress={() => add(true)} />
          <Button label="종목 바꾸기" onPress={() => onPickExercise(session, item)} />
          <Button label="종목 빼기" onPress={() => showUndo(`${name} 뺌`, removePastExercise(item))} />
        </View>
      ) : null}
    </View>
  );
}
