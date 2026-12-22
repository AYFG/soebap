import { queryOptions } from '@tanstack/react-query';

import { BODY_WEIGHT_TABLES, listBodyWeights } from '@/entities/body-weight';
import { CARDIO_KINDS, CARDIO_TABLES, listCardio, type CardioKind } from '@/entities/cardio';
import { getExercise } from '@/entities/exercise';
import { WORKOUT_TABLES } from '@/entities/workout';
import { listWorkSets, type DatedSet } from '@/entities/workout-set';

import { averageSeries, cardioSeries, exerciseSeries } from '../model/series';

const EVER = '0000-00-00';
const FOREVER = '9999-99-99';
const allWeights = () => listBodyWeights(EVER, FOREVER);

export const progressQuery = queryOptions({
  queryKey: ['progress'],
  queryFn: () => {
    const weights = allWeights();
    const byExercise = new Map<string, DatedSet[]>();
    for (const s of listWorkSets()) {
      const own = byExercise.get(s.exerciseId);
      if (own) own.push(s);
      else byExercise.set(s.exerciseId, [s]);
    }
    const cardio = listCardio(EVER, FOREVER);
    return {
      weights,
      averages: averageSeries(weights),
      // 최근에 한 종목부터
      exercises: [...byExercise]
        .sort(([, a], [, b]) => b.at(-1)!.date.localeCompare(a.at(-1)!.date))
        .map(([id, sets]) => {
          const exercise = getExercise(id);
          return { exercise, ...exerciseSeries(exercise, sets, weights) };
        }),
      cardio: CARDIO_KINDS.map((kind) => ({ kind, ...cardioSeries(kind, cardio.filter((c) => c.kind === kind)) })).filter(
        (c) => c.duration.length > 0,
      ),
    };
  },
  meta: { tables: [...WORKOUT_TABLES, ...CARDIO_TABLES, ...BODY_WEIGHT_TABLES] },
});

export const exerciseProgressQuery = (id: string) =>
  queryOptions({
    queryKey: ['progress', 'exercise', id],
    queryFn: () => {
      const exercise = getExercise(id);
      return { exercise, ...exerciseSeries(exercise, listWorkSets(id), allWeights()) };
    },
    meta: { tables: WORKOUT_TABLES },
  });

export const cardioProgressQuery = (kind: CardioKind) =>
  queryOptions({
    queryKey: ['progress', 'cardio', kind],
    queryFn: () => cardioSeries(kind, listCardio(EVER, FOREVER).filter((c) => c.kind === kind)),
    meta: { tables: CARDIO_TABLES },
  });
