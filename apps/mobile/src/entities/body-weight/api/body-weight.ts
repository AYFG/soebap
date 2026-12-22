import { and, desc, eq, lte } from 'drizzle-orm';

import { db, schema } from '@/shared/db';

import { average7d } from '../model/average';

const table = schema.bodyWeight;

/** 체중을 재는 화면은 아직 없어서 지금은 늘 null 이다. */
export function getBodyWeightAverage(date: string): number | null {
  const records = db
    .select({ date: table.date, weightKg: table.weightKg })
    .from(table)
    .where(and(eq(table.deleted, false), lte(table.date, date)))
    .orderBy(desc(table.date))
    .limit(7)
    .all();
  return average7d(records, date);
}
