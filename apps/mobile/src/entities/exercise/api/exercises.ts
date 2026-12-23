import { queryOptions } from '@tanstack/react-query';
import { asc, eq } from 'drizzle-orm';

import { db, insertRow, schema, transact, updateRow } from '@/shared/db';

import { DEFAULT_EXERCISES } from '../model/default-exercises';
import { REST_STEP_SECONDS, type BodyPart, type Equipment, type Exercise } from '../model/types';

const table = schema.workoutExercise;

const NEW_EXERCISE = { restSeconds: 120, incrementKg: 2.5 };
const DEFAULT_BAR_WEIGHT_KG = 20;

export function createExercise(input: { name: string; bodyPart: BodyPart; equipment: Equipment }): string {
  return insertRow(table, {
    ...NEW_EXERCISE,
    ...input,
    barWeightKg: input.equipment === 'BARBELL' ? DEFAULT_BAR_WEIGHT_KG : null,
  });
}

/** 종목이 하나도 없을 때(처음 실행)만 기본 종목을 넣는다. */
export function seedExercises(): void {
  if (db.select({ id: table.id }).from(table).limit(1).get()) return;
  transact(() => {
    for (const [bodyPart, equipment, name] of DEFAULT_EXERCISES) createExercise({ name, bodyPart, equipment });
  });
}

/** 지운 종목도 지난 운동과 되돌리기에서 필요하므로 id 로는 찾을 수 있다. */
export function getExercise(id: string): Exercise {
  const row = db.select().from(table).where(eq(table.id, id)).get();
  if (!row) throw new Error(`종목이 없습니다: ${id}`);
  return row;
}

export function listExercises(): Exercise[] {
  return db.select().from(table).where(eq(table.deleted, false)).orderBy(asc(table.id)).all();
}

/** 이름이 같으면 서버의 종목별 조회에서 기록이 섞이므로, 숨긴 종목까지 찾아 막는다. */
export function findSameName(name: string, exceptId?: string): Exercise | undefined {
  const key = (s: string) => s.trim().normalize('NFC').toLowerCase();
  return db.select().from(table).all().find((e) => e.id !== exceptId && key(e.name) === key(name));
}

export const listHiddenExercises = (): Exercise[] =>
  db.select().from(table).where(eq(table.deleted, true)).orderBy(asc(table.name)).all();

export function updateExercise(
  id: string,
  values: Partial<Pick<Exercise, 'name' | 'bodyPart' | 'restSeconds' | 'incrementKg' | 'barWeightKg' | 'deleted'>>,
): void {
  updateRow(table, id, values);
}

/** 바뀐 만큼(초)을 돌려준다. 15초 아래로는 내리지 않는다. */
export function adjustRest(id: string, deltaSeconds: number): number {
  const { restSeconds } = getExercise(id);
  const next = Math.max(REST_STEP_SECONDS, restSeconds + deltaSeconds);
  if (next !== restSeconds) updateExercise(id, { restSeconds: next });
  return next - restSeconds;
}

export const hiddenExercisesQuery = queryOptions({
  queryKey: ['exercises', 'hidden'],
  queryFn: () => listHiddenExercises(),
  meta: { tables: ['workout_exercise'] },
});

export const exercisesQuery = queryOptions({
  queryKey: ['exercises'],
  queryFn: () => listExercises(),
  meta: { tables: ['workout_exercise'] },
});
