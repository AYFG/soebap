import { queryOptions } from '@tanstack/react-query';
import { and, desc, eq, lte } from 'drizzle-orm';

import { db, insertRow, schema, updateRow } from '@/shared/db';

import type { Goal, GoalValues } from '../model/suggest';

const table = schema.bodyGoal;
export const GOAL_TABLES = ['body_goal'];

/** 그 날짜에 적용되는 목표 */
export function getGoal(date: string): Goal | null {
  return (
    db
      .select()
      .from(table)
      .where(and(eq(table.deleted, false), lte(table.startDate, date)))
      .orderBy(desc(table.startDate), desc(table.id))
      .limit(1)
      .get() ?? null
  );
}

/** 오늘부터 적용한다. 지난 날의 목표는 그대로 두고, 오늘 이미 정했으면 그 값을 고친다. */
export function saveGoal(today: string, values: GoalValues): () => void {
  const before = getGoal(today);
  if (before?.startDate === today) {
    updateRow(table, before.id, values);
    const { targetWeightKg, weeklyLossKg, kcal, proteinG, sex, heightCm, birthYear, activity } = before;
    return () =>
      updateRow(table, before.id, { targetWeightKg, weeklyLossKg, kcal, proteinG, sex, heightCm, birthYear, activity });
  }
  const id = insertRow(table, { ...values, startDate: today });
  return () => updateRow(table, id, { deleted: true });
}

export const goalQuery = (date: string) =>
  queryOptions({
    queryKey: ['goal', date],
    queryFn: () => getGoal(date),
    meta: { tables: GOAL_TABLES },
  });
