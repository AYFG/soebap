import { queryOptions } from '@tanstack/react-query';
import { asc, eq } from 'drizzle-orm';

import { db, insertRow, schema, transact, updateRow } from '@/shared/db';
import { nameKey } from '@/shared/lib/name';

import { DEFAULT_EXERCISES, type ExercisePicture } from '../model/default-exercises';
import { MAX_REST_SECONDS, REST_STEP_SECONDS, type BodyPart, type Equipment, type Exercise } from '../model/types';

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
  return [...listExercises(), ...listHiddenExercises()].find((e) => e.id !== exceptId && nameKey(e.name) === nameKey(name));
}

/** 숨긴 종목. 기록을 합치면서 같은 이름의 다른 종목으로 모은 것은 숨긴 것이 아니므로 뺀다. */
export function listHiddenExercises(): Exercise[] {
  const all = db.select().from(table).orderBy(asc(table.name), asc(table.id)).all();
  const names = new Set(all.filter((e) => !e.deleted).map((e) => nameKey(e.name)));
  const used = new Set(
    [schema.workoutRoutineExercise, schema.workoutSessionExercise].flatMap((t) =>
      db.selectDistinct({ id: t.exerciseId }).from(t).all().map((r) => r.id),
    ),
  );
  const hidden = all.filter((e) => e.deleted);
  for (const e of hidden) if (used.has(e.id)) names.add(nameKey(e.name));
  return hidden.filter((e) => used.has(e.id) || (!names.has(nameKey(e.name)) && names.add(nameKey(e.name))));
}

export function updateExercise(
  id: string,
  values: Partial<Pick<Exercise, 'name' | 'bodyPart' | 'restSeconds' | 'incrementKg' | 'barWeightKg' | 'deleted'>>,
): void {
  const before = getExercise(id);
  if (values.name !== undefined && values.name !== before.name) keepPicture(before);
  updateRow(table, id, values);
}

const pictureSetting = (id: string) => `exercisePicture:${id}`;

const defaultPicture = ({ name, equipment }: Exercise): ExercisePicture | undefined =>
  DEFAULT_EXERCISES.find((d) => d[1] === equipment && nameKey(d[2]) === nameKey(name))?.[3];

/** 기본 종목의 이름을 고치면 이름으로 그림을 찾을 수 없으므로, 고치기 전에 어느 그림인지 이 휴대폰에 적어 둔다. */
function keepPicture(exercise: Exercise): void {
  const picture = defaultPicture(exercise);
  if (picture) db.insert(schema.localSetting).values({ key: pictureSetting(exercise.id), value: picture }).onConflictDoNothing().run();
}

/** 종목 id 마다 자세 그림. 직접 만든 종목은 없다. 숨긴 종목도 지금 하는 운동에는 나오므로 함께 찾는다. */
export function listExercisePictures(): Map<string, ExercisePicture> {
  const kept = new Map(db.select().from(schema.localSetting).all().map((r) => [r.key, r.value]));
  return new Map(
    db.select().from(table).all().flatMap((e) => {
      const picture = (kept.get(pictureSetting(e.id)) as ExercisePicture | undefined) ?? defaultPicture(e);
      return picture ? [[e.id, picture] as const] : [];
    }),
  );
}

/** 바뀐 만큼(초)을 돌려준다. 15초와 한 시간 사이에서만 바꾼다. */
export function adjustRest(id: string, deltaSeconds: number): number {
  const { restSeconds } = getExercise(id);
  const next = Math.min(MAX_REST_SECONDS, Math.max(REST_STEP_SECONDS, restSeconds + deltaSeconds));
  if (next !== restSeconds) updateExercise(id, { restSeconds: next });
  return next - restSeconds;
}

export const hiddenExercisesQuery = queryOptions({
  queryKey: ['exercises', 'hidden'],
  queryFn: () => listHiddenExercises(),
  meta: { tables: ['workout_exercise', 'workout_routine_exercise', 'workout_session_exercise'] },
});

export const exercisePicturesQuery = queryOptions({
  queryKey: ['exercises', 'pictures'],
  queryFn: () => listExercisePictures(),
  meta: { tables: ['workout_exercise', 'local_setting'] },
});

export const exercisesQuery = queryOptions({
  queryKey: ['exercises'],
  queryFn: () => listExercises(),
  meta: { tables: ['workout_exercise'] },
});
