import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';

import { routinesQuery } from '@/entities/routine';
import { getLastWorkoutDate, type SessionExercise, type WorkoutSession } from '@/entities/workout';
import { addPastFreeWorkout, addPastWorkout } from '@/features/add-past-workout';
import { addPastExercises, removePastSet, swapPastExercise } from '@/features/edit-past-workout';
import { SetEditor } from '@/features/edit-set';
import { formatDate, routineLetter, useToday } from '@/shared/lib';
import { Button, Header, Screen, showUndo, Txt } from '@/shared/ui';
import { ExercisePicker } from '@/widgets/exercise-picker';

import { dayQuery } from '../api/history';
import { DayBody } from './day-body';
import { DayDetail } from './day-detail';
import { MonthCalendar } from './month-calendar';

const NONE: string[] = [];

export function WorkoutHistoryPage() {
  const router = useRouter();
  const { today } = useToday();
  const [date, setDate] = useState(() => getLastWorkoutDate() ?? today);
  const [month, setMonth] = useState(date.slice(0, 7));
  const [setId, setSetId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState<{ session: WorkoutSession; swap?: SessionExercise } | 'FREE' | null>(null);
  const { data: day } = useQuery(dayQuery(date));
  const { data: routines } = useQuery(routinesQuery);

  const selected = day?.workouts
    .flatMap((w) => w.exercises)
    .flatMap((e) => [...e.warmups, ...e.sets].map((set) => ({ set, item: e })))
    .find(({ set }) => set.id === setId);

  const select = (next: string) => {
    setDate(next);
    setSetId(null);
    setAdding(false);
  };

  useEffect(() => {
    if (!picking) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPicking(null);
      return true;
    });
    return () => sub.remove();
  }, [picking]);

  if (picking === 'FREE') {
    return (
      <Screen>
        <ExercisePicker
          title="자유 운동"
          excludeIds={NONE}
          onCancel={() => setPicking(null)}
          onDone={(ids) => {
            setPicking(null);
            setAdding(false);
            showUndo('자유 운동 추가함', addPastFreeWorkout(ids, date));
          }}
        />
      </Screen>
    );
  }

  if (picking) {
    const { session, swap } = picking;
    const own = day?.workouts.find((w) => w.session.id === session.id)?.exercises ?? [];
    return (
      <Screen>
        <ExercisePicker
          title={swap ? '종목 바꾸기' : '종목 추가'}
          single={!!swap}
          excludeIds={own.filter((e) => e.sets.length + e.warmups.length > 0).map((e) => e.exerciseId)}
          onCancel={() => setPicking(null)}
          onDone={(ids) => {
            setPicking(null);
            if (swap) return showUndo(`${swap.exercise.name} 바꿈`, swapPastExercise(swap, ids[0]!));
            const { setId, undo } = addPastExercises(session, ids);
            setSetId(setId);
            showUndo(`종목 ${ids.length}개 추가함`, undo);
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="지난 기록" onBack={() => router.back()} />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 24 }}>
        <MonthCalendar month={month} selected={date} today={today} onChangeMonth={setMonth} onSelect={select} />
        <Txt className="px-6 pb-2 pt-6 text-muted">{formatDate(date)}</Txt>
        {day ? (
          <>
            <DayDetail workouts={day.workouts} cardio={day.cardio} selectedSetId={setId} onSelectSet={setSetId} onPickExercise={(session, swap) => setPicking({ session, swap })} />
            {day.workouts.length + day.cardio.length === 0 ? <Txt className="px-6">운동 기록 없음</Txt> : null}
            <View className="mt-4 flex-row px-3">
              {day.workouts.length === 0 ? <Button label="운동 추가" onPress={() => setAdding(!adding)} /> : null}
              <Button label="유산소 추가" onPress={() => router.push({ pathname: '/cardio', params: { date } })} />
            </View>
            {adding && day.workouts.length === 0 ? (
              <View className="flex-row flex-wrap gap-2 px-6 pt-2">
                {routines?.routines.map((r) =>
                  r.exercises.length > 0 ? (
                    <Button
                      key={r.id}
                      label={`${routineLetter(r.position)} ${r.name}`}
                      variant="line"
                      onPress={() => {
                        setAdding(false);
                        showUndo('운동 추가함', addPastWorkout(r.id, date));
                      }}
                    />
                  ) : null,
                )}
                <Button label="자유 운동" variant="line" onPress={() => setPicking('FREE')} />
              </View>
            ) : null}
            <DayBody date={date} meals={day.meals} bodyWeight={day.bodyWeight} />
          </>
        ) : null}
      </ScrollView>
      {selected ? (
        <SetEditor
          key={selected.set.id}
          exercise={selected.item.exercise}
          set={selected.set}
          onRemove={() => removePastSet(selected.item, selected.set)}
          onClose={() => setSetId(null)}
        />
      ) : null}
    </Screen>
  );
}
