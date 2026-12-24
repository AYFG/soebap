import { queryOptions } from '@tanstack/react-query';
import { asc, eq, isNull } from 'drizzle-orm';

import { db, schema } from '@/shared/db';

import { NUTRIENTS, type Food, type Nutrient } from '../model/meal';

const table = schema.localFoodEstimate;

export type WantedEstimate = typeof table.$inferSelect;

/** 뒤에서 채울 칸을 적는다. 비었으면 채우지 않는다. */
export function wantEstimate(itemId: string, nutrients: readonly Nutrient[]): void {
  db.delete(table).where(eq(table.itemId, itemId)).run();
  if (nutrients.length > 0) db.insert(table).values({ itemId, nutrients: [...nutrients], error: null }).run();
}

export const blankNutrients = (food: Pick<Food, Nutrient>): Nutrient[] => NUTRIENTS.filter((key) => food[key] === null);

export const dropEstimate = (itemId: string): void => wantEstimate(itemId, []);

export function failEstimate(itemId: string, error: string | null): void {
  db.update(table).set({ error }).where(eq(table.itemId, itemId)).run();
}

export const listWantedEstimates = (): WantedEstimate[] => db.select().from(table).orderBy(asc(table.itemId)).all();

/** 다음에 추정할 음식. 하지 못한 것은 뺀다. */
export const nextWantedEstimate = (): WantedEstimate | null => db.select().from(table).where(isNull(table.error)).orderBy(asc(table.itemId)).get() ?? null;

export const wantedEstimatesQuery = queryOptions({
  queryKey: ['wanted-estimates'],
  queryFn: () => listWantedEstimates(),
  meta: { tables: ['local_food_estimate'] },
});
