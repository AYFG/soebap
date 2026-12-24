import { queryOptions } from '@tanstack/react-query';
import { asc, eq, isNull } from 'drizzle-orm';

import { db, schema } from '@/shared/db';

import { NUTRIENTS, unknownNotes, type Food, type MealItem, type Nutrient } from '../model/meal';

const table = schema.localFoodEstimate;

export type FoodEstimate = typeof table.$inferSelect;
type Values = Omit<FoodEstimate, 'itemId'>;

const EMPTY: Values = { wanted: [], error: null, estimated: [], grams: null, understoodAs: null };

export const blankNutrients = (food: Pick<Food, Nutrient>): Nutrient[] => NUTRIENTS.filter((key) => food[key] === null);

/** itemId 는 등록한 음식이나 자주 먹는 메뉴의 id */
export const getEstimate = (itemId: string): FoodEstimate | null => db.select().from(table).where(eq(table.itemId, itemId)).get() ?? null;

/** 통째로 바꿔 적는다. 적을 것이 없거나 null 이면 지운다. */
export function setEstimate(itemId: string, values: Partial<Values> | null): void {
  db.delete(table).where(eq(table.itemId, itemId)).run();
  const row = { ...EMPTY, ...values, itemId };
  if (row.wanted.length + row.estimated.length > 0) db.insert(table).values(row).run();
}

/** 빈 칸을 뒤에서 채우게 한다. */
export const wantEstimate = (item: Food & Pick<MealItem, 'id'>): void => setEstimate(item.id, { ...getEstimate(item.id), wanted: blankNutrients(item), error: null });

export const listEstimates = (): FoodEstimate[] => db.select().from(table).orderBy(asc(table.itemId)).all();

/** 시키면 채울 수 있는지. 채우는 중이거나 모르는 음식이면 아니다. */
export const canFill = (item: Food, row: FoodEstimate | undefined): boolean =>
  blankNutrients(item).length > 0 && row?.error !== 'UNKNOWN_FOOD' && !(row && row.wanted.length > 0 && row.error === null);

/** 다음에 채울 음식. 하지 못한 것은 뺀다. */
export const nextWantedEstimate = (): FoodEstimate | null =>
  db.select().from(table).where(isNull(table.error)).orderBy(asc(table.itemId)).all().find((r) => r.wanted.length > 0) ?? null;

export const estimatesQuery = queryOptions({
  queryKey: ['food-estimates'],
  queryFn: () => listEstimates(),
  meta: { tables: ['local_food_estimate'] },
});

/** 추정한 값인 칸. 적어 둔 것이 없으면(다른 휴대폰에서 온 기록) 출처로 안다. */
export const estimatedNutrients = (item: Pick<MealItem, Nutrient | 'source'>, row: Pick<FoodEstimate, 'estimated'> | null | undefined): Nutrient[] =>
  NUTRIENTS.filter((key) => item[key] !== null && (row ? row.estimated.includes(key) : item.source === 'AI'));

/** 합계가 실제보다 적을 수 있음을 알리는 말. 계산하고 있는 음식은 적지 않은 것으로 세지 않는다. */
export function totalNotes(items: readonly MealItem[], estimates: readonly FoodEstimate[]): string[] {
  const rows = new Map(estimates.map((e) => [e.itemId, e]));
  const wanted = (item: MealItem) => {
    const row = rows.get(item.id);
    return row && row.error === null ? row.wanted : [];
  };
  return unknownNotes(items, wanted);
}
