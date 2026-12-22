import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { routinesQuery } from '@/entities/routine';
import { getLastWorkoutDate } from '@/entities/workout';
import { addPastWorkout } from '@/features/add-past-workout';
import { SetEditor } from '@/features/edit-set';
import { formatDate, localDate, routineLetter } from '@/shared/lib';
import { Button, Header, Screen, showUndo, Txt } from '@/shared/ui';

import { dayQuery } from '../api/history';
import { DayBody } from './day-body';
import { DayDetail } from './day-detail';
import { MonthCalendar } from './month-calendar';

export function WorkoutHistoryPage() {
  const router = useRouter();
  const [today] = useState(() => localDate(Date.now()));
  const [date, setDate] = useState(() => getLastWorkoutDate() ?? today);
  const [month, setMonth] = useState(date.slice(0, 7));
  const [setId, setSetId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { data: day } = useQuery(dayQuery(date));
  const { data: routines } = useQuery(routinesQuery);

  const selected = day?.workouts
    .flatMap((w) => w.exercises)
    .flatMap((e) => [...e.warmups, ...e.sets].map((set) => ({ set, exercise: e.exercise })))
    .find(({ set }) => set.id === setId);

  const select = (next: string) => {
    setDate(next);
    setSetId(null);
    setAdding(false);
  };

  return (
    <Screen>
      <Header title="지난 기록" onBack={() => router.back()} />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 24 }}>
        <MonthCalendar month={month} selected={date} today={today} onChangeMonth={setMonth} onSelect={select} />
        <Txt className="px-6 pb-2 pt-6 text-muted">{formatDate(date)}</Txt>
        {day ? (
          <>
            <DayDetail workouts={day.workouts} cardio={day.cardio} selectedSetId={setId} onSelectSet={setSetId} />
            {day.workouts.length + day.cardio.length === 0 ? <Txt className="px-6">운동 기록 없음</Txt> : null}
            <View className="mt-4 flex-row px-3">
              {day.workouts.length === 0 ? <Button label="운동 추가" onPress={() => setAdding(!adding)} /> : null}
              <Button label="유산소 추가" onPress={() => router.push({ pathname: '/cardio', params: { date } })} />
            </View>
            {adding && day.workouts.length === 0 ? (
              <View className="flex-row flex-wrap gap-2 px-6 pt-2">
                {routines?.routines.map((r, i) =>
                  r.exercises.length > 0 ? (
                    <Button
                      key={r.id}
                      label={`${routineLetter(i)} ${r.name}`}
                      variant="line"
                      onPress={() => {
                        setAdding(false);
                        showUndo('운동 추가함', addPastWorkout(r.id, date));
                      }}
                    />
                  ) : null,
                )}
              </View>
            ) : null}
            <DayBody date={date} meals={day.meals} bodyWeight={day.bodyWeight} />
          </>
        ) : null}
      </ScrollView>
      {selected ? (
        <SetEditor key={selected.set.id} exercise={selected.exercise} set={selected.set} onClose={() => setSetId(null)} />
      ) : null}
    </Screen>
  );
}
