import { queryOptions } from '@tanstack/react-query';
import { and, asc, between, desc, eq, lte } from 'drizzle-orm';

import { db, insertRow, schema, updateRow } from '@/shared/db';

import { normalizeCardio, type Cardio, type CardioKind, type CardioValues } from '../model/cardio';

const table = schema.workoutCardio;
export const CARDIO_TABLES = ['workout_cardio'];

export type CardioInput = CardioValues & Pick<Cardio, 'kind' | 'date' | 'sessionId'>;

export function getCardio(id: string): Cardio | null {
  return db.select().from(table).where(and(eq(table.id, id), eq(table.deleted, false))).get() ?? null;
}

/** 그 날짜까지의 기록 가운데 가장 최근 것. kind 를 빼면 종류를 가리지 않는다. */
export function getLastCardio(until: string, kind?: CardioKind): Cardio | null {
  return (
    db
      .select()
      .from(table)
      .where(and(eq(table.deleted, false), lte(table.date, until), kind ? eq(table.kind, kind) : undefined))
      .orderBy(desc(table.date), desc(table.id))
      .limit(1)
      .get() ?? null
  );
}

export function createCardio(input: CardioInput): string {
  return insertRow(table, { ...input, ...normalizeCardio(input.kind, input) });
}

export function updateCardio(id: string, input: CardioInput): void {
  updateRow(table, id, {
    kind: input.kind,
    date: input.date,
    sessionId: input.sessionId,
    ...normalizeCardio(input.kind, input),
  });
}

export function setCardioDeleted(id: string, deleted: boolean): void {
  updateRow(table, id, { deleted });
}

export const listCardio = (from: string, to: string): Cardio[] =>
  db
    .select()
    .from(table)
    .where(and(eq(table.deleted, false), between(table.date, from, to)))
    .orderBy(asc(table.date), asc(table.id))
    .all();

/** 묶인 운동을 지우면 따로 기록한 것으로 바꾼다. 되돌리는 함수를 돌려준다. */
export function unlinkCardio(sessionId: string): () => void {
  const linked = db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.sessionId, sessionId), eq(table.deleted, false)))
    .all();
  for (const { id } of linked) updateRow(table, id, { sessionId: null });
  return () => {
    for (const { id } of linked) updateRow(table, id, { sessionId });
  };
}

export const sessionCardioQuery = (sessionId: string) =>
  queryOptions({
    queryKey: ['cardio', 'session', sessionId],
    queryFn: () =>
      db
        .select()
        .from(table)
        .where(and(eq(table.sessionId, sessionId), eq(table.deleted, false)))
        .orderBy(asc(table.id))
        .all(),
    meta: { tables: CARDIO_TABLES },
  });
