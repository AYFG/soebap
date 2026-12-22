import { queryOptions } from '@tanstack/react-query';
import { asc, eq, isNull } from 'drizzle-orm';

import { db, schema } from '@/shared/db';

const table = schema.localMealPhoto;

export type MealPhoto = typeof table.$inferSelect;

/** 확인할 사진. 오래된 것부터 */
export const listPendingPhotos = (): MealPhoto[] =>
  db.select().from(table).where(isNull(table.confirmedAt)).orderBy(asc(table.date), asc(table.takenAt), asc(table.id)).all();

/** 아직 분석하지 않은 사진. 실패한 것은 사용자가 다시 시킬 때까지 뺀다. */
export const nextPhotoToAnalyze = (): MealPhoto | null =>
  listPendingPhotos().find((p) => p.foods === null && p.analysisError === null) ?? null;

export const getPhoto = (id: string): MealPhoto | null => db.select().from(table).where(eq(table.id, id)).get() ?? null;

export const listPhotoIds = (): string[] => db.select({ id: table.id }).from(table).all().map((r) => r.id);

export function insertPhotos(photos: readonly MealPhoto[]): void {
  if (photos.length > 0) db.insert(table).values([...photos]).run();
}

export function updatePhoto(id: string, values: Partial<Omit<MealPhoto, 'id'>>): void {
  db.update(table).set(values).where(eq(table.id, id)).run();
}

export function deletePhoto(id: string): void {
  db.delete(table).where(eq(table.id, id)).run();
}

export const pendingPhotosQuery = queryOptions({
  queryKey: ['meal-photos', 'pending'],
  queryFn: () => listPendingPhotos(),
  meta: { tables: ['local_meal_photo'] },
});
