import { queryOptions } from '@tanstack/react-query';

import { BODY_WEIGHT_TABLES, getBodyWeight } from '@/entities/body-weight';
import { CARDIO_TABLES, listCardio } from '@/entities/cardio';
import { listDayMeals, MEAL_TABLES } from '@/entities/meal';
import { listRoutines } from '@/entities/routine';
import { getWorkout, listPastSessions, WORKOUT_TABLES } from '@/entities/workout';
import { routineLetter } from '@/shared/lib';

const tables = [...WORKOUT_TABLES, ...CARDIO_TABLES, 'workout_routine', 'local_workout_state'];

/** 지금 루틴 순서의 글자. 지운 루틴과 루틴 없이 한 운동은 글자가 없다. */
function letters() {
  const index = new Map(listRoutines().map((r, i) => [r.id, routineLetter(i)]));
  return (routineId: string | null) => (routineId === null ? '자유 운동' : (index.get(routineId) ?? '운동'));
}

/** 날짜마다 달력에 적을 말. 운동은 루틴의 글자, 유산소만 한 날은 '유산소' */
export const monthQuery = (month: string) =>
  queryOptions({
    queryKey: ['history', 'month', month],
    queryFn: () => {
      const [from, to] = [`${month}-01`, `${month}-31`];
      const letterOf = letters();
      const labels: Record<string, string> = {};
      for (const c of listCardio(from, to)) labels[c.date] = '유산소';
      const sessions: Record<string, string[]> = {};
      for (const s of listPastSessions(from, to)) (sessions[s.date] ??= []).unshift(letterOf(s.routineId));
      for (const [date, all] of Object.entries(sessions)) labels[date] = all.join(' ');
      return labels;
    },
    meta: { tables },
  });

export const dayQuery = (date: string) =>
  queryOptions({
    queryKey: ['history', 'day', date],
    queryFn: () => {
      const letterOf = letters();
      return {
        workouts: listPastSessions(date, date)
          .reverse()
          .map((s) => ({ ...getWorkout(s.id)!, letter: letterOf(s.routineId) })),
        cardio: listCardio(date, date),
        bodyWeight: getBodyWeight(date),
        meals: listDayMeals(date),
      };
    },
    meta: { tables: [...tables, ...BODY_WEIGHT_TABLES, ...MEAL_TABLES] },
  });
