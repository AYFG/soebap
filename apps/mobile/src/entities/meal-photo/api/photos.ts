import { queryOptions } from '@tanstack/react-query';
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';

import { db, schema } from '@/shared/db';

const table = schema.localMealPhoto;

export type MealPhoto = typeof table.$inferSelect;
export type PhotoFood = NonNullable<MealPhoto['draft']>[number];

type Analyzed = NonNullable<MealPhoto['foods']>[number];

const fromAnalysis = ({ confidence, carbsG, fatG, ...food }: Analyzed): PhotoFood => ({
  ...food,
  carbsG: carbsG ?? null,
  fatG: fatG ?? null,
  source: 'AI',
  ...(confidence === 'LOW' ? { unsure: true } : {}),
});

/** 확인할 음식. 고친 것이 있으면 그것, 없으면 분석한 그대로 */
export const photoFoods = (photo: MealPhoto): PhotoFood[] => photo.draft?.map((f) => ({ ...f, carbsG: f.carbsG ?? null, fatG: f.fatG ?? null })) ?? (photo.foods ?? []).map(fromAnalysis);

/** 확인할 사진. 오래된 것부터 */
export const listPendingPhotos = (): MealPhoto[] =>
  db.select().from(table).where(isNull(table.confirmedAt)).orderBy(asc(table.date), asc(table.takenAt), asc(table.id)).all();

/** 아직 분석하지 않은 사진. 실패한 것은 사용자가 다시 시킬 때까지 뺀다. */
export const nextPhotoToAnalyze = (): MealPhoto | null =>
  listPendingPhotos().find((p) => p.foods === null && p.analysisError === null) ?? null;

export const getPhoto = (id: string): MealPhoto | null => db.select().from(table).where(eq(table.id, id)).get() ?? null;

/** 그 음식을 기록한 사진 */
export const findPhotoOf = (itemId: string): MealPhoto | null =>
  db.select().from(table).where(isNotNull(table.confirmedAt)).all().find((p) => p.itemIds?.includes(itemId)) ?? null;

export const listPhotoIds = (): string[] => db.select({ id: table.id }).from(table).all().map((r) => r.id);

/** 백업에는 사진 파일이 없다. 복원해서 파일이 없는 사진을 치우고, 확인할 음식이 남은 것은 둔다. */
export function removeLostPhotos(hasFile: (id: string) => boolean): void {
  for (const p of db.select().from(table).all()) {
    if ((p.confirmedAt !== null || (p.foods === null && p.draft === null)) && !hasFile(p.id)) deletePhoto(p.id);
  }
}

export function insertPhotos(photos: readonly MealPhoto[]): void {
  if (photos.length > 0) db.insert(table).values([...photos]).run();
}

export function updatePhoto(id: string, values: Partial<Omit<MealPhoto, 'id'>>): void {
  db.update(table).set(values).where(eq(table.id, id)).run();
}

/** 분석한 음식을 적는다. 그 사이 직접 적은 것이 있으면 뒤에 더한다. */
export function saveAnalysis(id: string, foods: Analyzed[]): void {
  const draft = getPhoto(id)?.draft;
  updatePhoto(id, { foods, analysisError: null, ...(draft ? { draft: [...draft, ...foods.map(fromAnalysis)] } : {}) });
}

export function deletePhoto(id: string): void {
  db.delete(table).where(eq(table.id, id)).run();
}

/** 그날 확인을 마친 사진. 찍은 순서 */
export const listSavedPhotos = (date: string): MealPhoto[] =>
  db
    .select()
    .from(table)
    .where(and(eq(table.date, date), isNotNull(table.confirmedAt)))
    .orderBy(asc(table.takenAt), asc(table.id))
    .all();

export const savedPhotosQuery = (date: string) =>
  queryOptions({
    queryKey: ['meal-photos', 'saved', date],
    queryFn: () => listSavedPhotos(date),
    meta: { tables: ['local_meal_photo'] },
  });

export const savedPhotoQuery = (id: string) =>
  queryOptions({
    queryKey: ['meal-photos', 'one', id],
    queryFn: () => getPhoto(id),
    meta: { tables: ['local_meal_photo'] },
  });

export const pendingPhotosQuery = queryOptions({
  queryKey: ['meal-photos', 'pending'],
  queryFn: () => listPendingPhotos(),
  meta: { tables: ['local_meal_photo'] },
});
