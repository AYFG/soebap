import { queryOptions } from '@tanstack/react-query';
import { and, count, eq, gt, inArray, lt } from 'drizzle-orm';

import type { Rejected, SyncRecord } from '@/shared/api';
import { db, schema, SYNC_TABLES, transact } from '@/shared/db';

import { toRecord, type SyncRow, type SyncType } from '../model/convert';

const rejections = schema.localSyncRejection;
export type SyncRejection = typeof rejections.$inferSelect;
export type PendingKey = { type: SyncType; id: string };

export const SYNC_TABLE_NAMES: readonly string[] = SYNC_TABLES.map((t) => t.type);

/** 아직 올리지 않은 기록. 상위 데이터부터. */
export function listPending({ skipRejected }: { skipRejected: boolean }): PendingKey[] {
  const rejected = new Map(skipRejected ? listRejections().map((r) => [r.id, r.revision]) : []);
  return SYNC_TABLES.flatMap(({ type, table }) =>
    db
      .select({ id: table.id, revision: table.revision })
      .from(table)
      .where(gt(table.revision, table.uploadedRevision))
      .orderBy(table.id)
      .all()
      .filter((r) => rejected.get(r.id) !== r.revision)
      .map(({ id }) => ({ type, id })),
  );
}

/** 보낼 때의 값으로 읽는다. 순서는 keys 와 같이 상위 데이터부터다. */
export function readRecords(keys: readonly PendingKey[]): SyncRecord[] {
  return SYNC_TABLES.flatMap(({ type, table }) => {
    const ids = keys.filter((k) => k.type === type).map((k) => k.id);
    if (ids.length === 0) return [];
    const rows = db.select().from(table).where(inArray(table.id, ids)).orderBy(table.id).all() as unknown as SyncRow[];
    return rows.map((row) => toRecord(type, row));
  });
}

/** 지운 것까지 모든 기록. 상위 데이터부터 */
export const readAllRecords = (): SyncRecord[] =>
  SYNC_TABLES.flatMap(({ type, table }) => (db.select().from(table).orderBy(table.id).all() as unknown as SyncRow[]).map((row) => toRecord(type, row)));

/** 서버가 처리한 revision 까지 올린 것으로 적는다. 그 사이 고친 기록은 revision 이 더 커서 다음에 다시 올라간다. */
export function markUploaded(applied: readonly { type: string; id: string; revision: number }[], rejected: readonly (Omit<Rejected, 'code'> & { code: string })[]): void {
  transact(() => {
    for (const { type, id, revision } of applied) {
      const table = SYNC_TABLES.find((t) => t.type === type)?.table;
      if (!table) continue;
      db.update(table).set({ uploadedRevision: revision }).where(and(eq(table.id, id), lt(table.uploadedRevision, revision))).run();
      db.delete(rejections).where(eq(rejections.id, id)).run();
    }
    for (const { id, type, revision, code, message } of rejected) {
      const values = { type, revision, code, message };
      db.insert(rejections).values({ id, ...values }).onConflictDoUpdate({ target: rejections.id, set: values }).run();
    }
  });
}

/** 다른 서버일 수 있으므로 새로 등록하면 전부 다시 올린다. 이미 있는 기록은 서버가 무시한다. */
export function resetUploaded(): void {
  transact(() => {
    for (const { table } of SYNC_TABLES) db.update(table).set({ uploadedRevision: 0 }).where(gt(table.uploadedRevision, 0)).run();
    db.delete(rejections).run();
  });
}

export const listRejections = (): SyncRejection[] => db.select().from(rejections).orderBy(rejections.id).all();

const countPending = (): number =>
  SYNC_TABLES.reduce(
    (sum, { table }) => sum + (db.select({ n: count() }).from(table).where(gt(table.revision, table.uploadedRevision)).get()?.n ?? 0),
    0,
  );

export const uploadStateQuery = queryOptions({
  queryKey: ['sync', 'upload-state'],
  queryFn: () => ({ pending: countPending(), rejections: listRejections() }),
  meta: { tables: [...SYNC_TABLE_NAMES, 'local_sync_rejection'] },
});
