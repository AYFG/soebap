import { queryOptions } from '@tanstack/react-query';
import { and, asc, between, desc, eq, lte } from 'drizzle-orm';

import { db, insertRow, schema, updateRow } from '@/shared/db';
import { addDays } from '@/shared/lib';

import { average7d, onePerDay } from '../model/average';

const table = schema.bodyWeight;
export const BODY_WEIGHT_TABLES = ['body_weight'];

export type BodyWeight = typeof table.$inferSelect;

/** 날짜 순서의 체중. 하루에 하나만 돌려준다. */
export function listBodyWeights(from: string, to: string): BodyWeight[] {
  return onePerDay(
    db
      .select()
      .from(table)
      .where(and(eq(table.deleted, false), between(table.date, from, to)))
      .orderBy(asc(table.date), asc(table.id))
      .all(),
  );
}

export const getBodyWeight = (date: string): BodyWeight | null => listBodyWeights(date, date)[0] ?? null;

/** 그 날짜까지의 기록 가운데 가장 최근 것 */
export function getLastBodyWeight(until: string): BodyWeight | null {
  return (
    db
      .select()
      .from(table)
      .where(and(eq(table.deleted, false), lte(table.date, until)))
      .orderBy(desc(table.date), desc(table.id))
      .limit(1)
      .get() ?? null
  );
}

/** 맨몸 종목의 볼륨과 1RM 에 쓰는, 기준일의 체중 7일 평균 */
export const getBodyWeightAverage = (date: string): number | null =>
  average7d(listBodyWeights(addDays(date, -6), date), date);

/** 같은 날 다시 적으면 그날 값을 바꾼다. 지운 날에 다시 적으면 지운 기록을 되살린다. */
export function setBodyWeight(date: string, weightKg: number, measuredAt: number | null): void {
  const existing =
    getBodyWeight(date) ?? db.select().from(table).where(eq(table.date, date)).orderBy(desc(table.id)).limit(1).get();
  if (existing) updateRow(table, existing.id, { weightKg, measuredAt, deleted: false });
  else insertRow(table, { date, weightKg, measuredAt });
}

export function deleteBodyWeight(id: string): void {
  updateRow(table, id, { deleted: true });
}

export const bodyWeightQuery = (date: string) =>
  queryOptions({
    queryKey: ['body-weight', date],
    queryFn: () => ({ record: getBodyWeight(date), averageKg: getBodyWeightAverage(date) }),
    meta: { tables: BODY_WEIGHT_TABLES },
  });
