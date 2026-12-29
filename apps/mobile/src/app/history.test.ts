import { QueryClient } from '@tanstack/react-query';
import { beforeAll, expect, test } from 'vitest';

import { listExercises, seedExercises } from '@/entities/exercise';
import { createRoutine, deleteRoutine, listRoutines } from '@/entities/routine';
import { createSession } from '@/entities/workout';
import { addPastWorkout } from '@/features/add-past-workout';
import { dayQuery, monthQuery } from '@/pages/workout-history/api/history';
import { migrateDatabase } from '@/shared/db';

beforeAll(async () => {
  await migrateDatabase();
  seedExercises();
});

const letters = () => new QueryClient().fetchQuery({ ...monthQuery('2030-01'), staleTime: 0 });

test('R5 루틴을 지우거나 새로 만들어도 지난 기록의 루틴 글자는 그대로다', async () => {
  const [exercise] = listExercises();
  const [a, b] = [createRoutine([exercise!.id]), createRoutine([exercise!.id])];
  addPastWorkout(a, '2030-01-01');
  addPastWorkout(b, '2030-01-02');
  createSession({ routineId: null, startedAt: null, date: '2030-01-03' }, []);
  const before = { '2030-01-01': 'A', '2030-01-02': 'B', '2030-01-03': '자유 운동' };
  expect(await letters()).toEqual(before);

  const undo = deleteRoutine(a);
  expect(await letters()).toEqual(before);
  const c = createRoutine([exercise!.id]);
  addPastWorkout(c, '2030-01-04');
  expect(await letters()).toEqual({ ...before, '2030-01-04': 'C' });
  expect((await new QueryClient().fetchQuery(dayQuery('2030-01-02'))).workouts[0]?.letter).toBe('B');
  undo();
  expect(listRoutines().map((r) => r.id)).toEqual([a, b, c]);
});
