import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, View, type ScrollViewInstance } from 'react-native';

import { getExercise } from '@/entities/exercise';
import { routinesQuery } from '@/entities/routine';
import {
  activeWorkoutQuery,
  canResume,
  finalSetOwner,
  getLastWorkoutDate,
  reopenSession,
  type SessionExercise,
  type Workout,
  type WorkoutSession,
} from '@/entities/workout';
import type { WorkoutSet } from '@/entities/workout-set';
import { addPastFreeWorkout, addPastWorkout } from '@/features/add-past-workout';
import { addPastExercises, removePastSet, setsToReweigh, swapPastExercise } from '@/features/edit-past-workout';
import { SetEditor } from '@/features/edit-set';
import { formatDate, routineLetter, useToday } from '@/shared/lib';
import { Button, ConfirmBar, dismissUndo, Header, Screen, showUndo, Txt } from '@/shared/ui';
import { ExercisePicker } from '@/widgets/exercise-picker';

import { dayQuery } from '../api/history';
import { DayBody } from './day-body';
import { DayDetail, hasSets, removeWorkout } from './day-detail';
import { MonthCalendar } from './month-calendar';
import { Reweigh } from './reweigh';

export function WorkoutHistoryPage() {
  const router = useRouter();
  const { today } = useToday();
  const [date, setDate] = useState(() => getLastWorkoutDate() ?? today);
  const [month, setMonth] = useState(date.slice(0, 7));
  const [setId, setSetId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  /** 지울지 묻고 있는 운동 */
  const [removingId, setRemovingId] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const [picking, setPicking] = useState<{ session: WorkoutSession; swap?: SessionExercise } | 'FREE' | null>(null);
  /** 무게를 다시 적은 뒤에 바꿀 종목 */
  const [reweighing, setReweighing] = useState<{ item: SessionExercise; exerciseId: string; sets: WorkoutSet[]; weights: Record<string, number> } | null>(null);
  const { data: day } = useQuery(dayQuery(date));
  const { data: active } = useQuery(activeWorkoutQuery);
  const { data: routines } = useQuery(routinesQuery);

  const selected = day?.workouts
    .flatMap((w) => w.exercises)
    .flatMap((e) => [...e.warmups, ...e.sets].map((set) => ({ set, item: e })))
    .find(({ set }) => set.id === setId);
  const removing = day?.workouts.find((w) => w.session.id === removingId);

  const select = (next: string) => {
    setDate(next);
    setSetId(null);
    setAdding(false);
    setReweighing(null);
    setRemovingId(null);
  };

  const swapTo = (item: SessionExercise, exerciseId: string, weights: Record<string, number> = {}) => {
    const sets = setsToReweigh(item, getExercise(exerciseId)).filter((s) => weights[s.id] === undefined);
    setReweighing(sets.length > 0 ? { item, exerciseId, sets, weights } : null);
    if (sets.length > 0) return;
    showUndo(`${item.exercise.name} 바꿈`, swapPastExercise(item, exerciseId, weights));
  };

  useEffect(() => {
    if (!picking && !reweighing) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPicking(null);
      setReweighing(null);
      return true;
    });
    return () => sub.remove();
  }, [picking, reweighing]);

  const pickExercise = (session: WorkoutSession, swap?: SessionExercise) => {
    setReweighing(null);
    setRemovingId(null);
    // 고르는 동안 세트가 되돌아가면 다른 종목에 잘못 옮겨진다.
    if (swap) dismissUndo();
    setPicking({ session, swap });
  };

  const resume = ({ session, exercises }: Workout) => {
    // 모든 종목을 마쳤으면 무엇을 더 할지 요약 화면에서 고른다.
    if (finalSetOwner(exercises)) {
      router.push({ pathname: '/summary/[id]', params: { id: session.id, resume: '1' } });
      return;
    }
    if (!reopenSession(session.id, Date.now())) return;
    // 운동하는 중에 지난 기록에서 고친 것을 되돌리면 하던 세트와 어긋난다.
    dismissUndo();
    router.replace('/workout');
  };

  const own = picking && picking !== 'FREE' ? (day?.workouts.find((w) => w.session.id === picking.session.id)?.exercises ?? []) : [];
  const pick = (ids: string[]) => {
    setPicking(null);
    if (!picking) return;
    if (picking === 'FREE') {
      setAdding(false);
      showUndo('자유 운동 추가함', addPastFreeWorkout(ids, date));
      return;
    }
    const { session, swap } = picking;
    if (swap) {
      setSetId(null);
      swapTo(swap, ids[0]!);
      return;
    }
    const added = addPastExercises(session, ids);
    setSetId(added.setId);
    showUndo(`종목 ${ids.length}개 추가함`, added.undo);
  };

  return (
    <View className="flex-1">
      {/* 종목을 고르고 돌아왔을 때 보던 자리에 있도록 아래에 그대로 둔다. */}
      <View className="flex-1" importantForAccessibility={picking ? 'no-hide-descendants' : 'auto'}>
        <Screen>
          <Header title="지난 기록" onBack={() => router.back()} right={<Button label="성장" onPress={() => router.push('/progress')} />} />
          <ScrollView ref={scroll} className="flex-1" contentContainerStyle={{ paddingBottom: 24 }}>
            <MonthCalendar month={month} selected={date} today={today} onChangeMonth={setMonth} onSelect={select} />
            <Txt className="px-6 pb-2 pt-6 text-muted">{formatDate(date)}</Txt>
            {day ? (
              <>
                <DayDetail
                  workouts={day.workouts}
                  cardio={day.cardio}
                  selectedSetId={setId}
                  onSelectSet={(id) => {
                    setReweighing(null);
                    setRemovingId(null);
                    setSetId(id);
                  }}
                  onPickExercise={pickExercise}
                  resumable={(w) => active === null && canResume(w, today)}
                  onResume={resume}
                />
                <DayBody date={date} meals={day.meals} bodyWeight={day.bodyWeight} />
                <View className="mt-4 flex-row px-3">
                  {day.workouts.length === 0 ? <Button label="운동 추가" onPress={() => setAdding(!adding)} /> : null}
                  {day.workouts.length === 1 ? <Button label="종목 추가" onPress={() => pickExercise(day.workouts[0]!.session)} /> : null}
                  <Button label="유산소 추가" onPress={() => router.push({ pathname: '/cardio', params: { date } })} />
                </View>
                {adding && day.workouts.length === 0 ? (
                  // 맨 아래에서 펼쳐지므로 고를 루틴이 보이게 내린다.
                  <View className="flex-row flex-wrap gap-2 px-6 pt-2" onLayout={() => scroll.current?.scrollToEnd()}>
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
                <View className="items-start px-3 pt-4">
                  {day.workouts
                    .filter((w) => w.exercises.some(hasSets))
                    .map(({ session, letter }) => (
                      <Button
                        key={session.id}
                        label={day.workouts.length > 1 ? `${letter} 지우기` : '운동 지우기'}
                        onPress={() => {
                          setSetId(null);
                          setReweighing(null);
                          setRemovingId(session.id);
                        }}
                      />
                    ))}
                </View>
              </>
            ) : null}
          </ScrollView>
          {reweighing ? (
            <Reweigh
              key={`${reweighing.exerciseId} ${reweighing.sets[0]!.id}`}
              exercise={getExercise(reweighing.exerciseId)}
              sets={reweighing.sets}
              onDone={(weights) => swapTo(reweighing.item, reweighing.exerciseId, { ...reweighing.weights, ...weights })}
              onCancel={() => setReweighing(null)}
            />
          ) : removing ? (
            <ConfirmBar
              title={removing.letter.endsWith('운동') ? `${removing.letter}을 지울까요?` : `${removing.letter} 운동을 지울까요?`}
              text={`종목 ${removing.exercises.filter(hasSets).length}개, 세트 ${removing.exercises.flatMap((e) => [...e.warmups, ...e.sets]).length}개를 지웁니다. 유산소 기록은 남습니다. 지운 직후에만 되돌릴 수 있습니다.`}
              onCancel={() => setRemovingId(null)}
              onConfirm={() => {
                setRemovingId(null);
                removeWorkout(removing.session.id);
              }}
            />
          ) : selected ? (
            <SetEditor
              key={selected.set.id}
              exercise={selected.item.exercise}
              set={selected.set}
              onRemove={() => removePastSet(selected.item, selected.set)}
              onClose={() => setSetId(null)}
            />
          ) : null}
        </Screen>
      </View>
      {picking ? (
        <View className="absolute inset-0 bg-background">
          <Screen>
            <ExercisePicker
              title={picking === 'FREE' ? '자유 운동' : picking.swap ? '종목 바꾸기' : '종목 추가'}
              single={picking !== 'FREE' && !!picking.swap}
              excludeIds={own.filter((e) => e.sets.length + e.warmups.length > 0).map((e) => e.exerciseId)}
              onCancel={() => setPicking(null)}
              onDone={pick}
            />
          </Screen>
        </View>
      ) : null}
    </View>
  );
}
