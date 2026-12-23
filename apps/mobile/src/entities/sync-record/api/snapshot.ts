import { eq } from 'drizzle-orm';

import type { SyncRecord } from '@/shared/api';
import { db, SYNC_TABLES, transact } from '@/shared/db';

import { fromRecord, toRecord, type SyncRow, type SyncType } from '../model/convert';
import { unify } from './unify';

/** 서버에서 받은 기록을 모두 합친다. 받은 것은 이미 올린 것으로 적는다. */
export const applySnapshot = (records: readonly SyncRecord[]): void =>
  void transact(() => {
    merge(records, true);
    // 받지 않은 것은 서버에 없다.
    unify({ incoming: idsOf(records), onServer: () => false });
  });

/**
 * 파일의 기록을 합친다. 서버에는 없을 수 있으므로 새로 들어온 것은 올릴 기록이 된다. 넣거나 바꾼 수를 돌려준다.
 * @param connected 서버에 연결해 두었는지. 새로 연결하면 올린 표시를 지우므로, 표시가 없어도 서버에 있을 수 있다.
 */
export const mergeRecords = (records: readonly SyncRecord[], { connected }: { connected: boolean }): number =>
  transact(() => {
    const changed = merge(records, false);
    unify({ incoming: idsOf(records), onServer: (row) => connected || row.uploadedRevision > 0 });
    return changed;
  });

/** 서버의 기록을 가져오지 않고 이 휴대폰의 것으로 덮는다. 서버는 revision 이 큰 것만 받으므로 그보다 크게 올린다. */
export function overrideSnapshot(records: readonly SyncRecord[]): void {
  transact(() => {
    for (const { type, table } of SYNC_TABLES) {
      const local = readLocal(table);
      for (const record of records) {
        const mine = record.type === type ? local.get(record.id) : undefined;
        if (mine) markSeen(type, table, mine, fromRecord(table, record));
      }
    }
  });
}

const CHUNK = 50;
type SyncTable = (typeof SYNC_TABLES)[number]['table'];

const idsOf = (records: readonly SyncRecord[]) => new Set(records.map((r) => r.id));

const readLocal = (table: SyncTable) => new Map((db.select().from(table).all() as unknown as SyncRow[]).map((r) => [r.id, r]));

/** 받은 순서(상위 데이터부터)대로 넣는다. 같은 id 는 revision 이 큰 쪽을 남기고, 하나라도 실패하면 모두 되돌린다. */
function merge(records: readonly SyncRecord[], uploaded: boolean): number {
  // 모르는 종류를 조용히 버리면 기록이 빠진 것을 알 수 없다.
  const unknown = records.find((r) => !SYNC_TABLES.some((t) => t.type === r.type));
  if (unknown) throw new Error(`앱이 모르는 기록입니다: ${unknown.type}`);
  let changed = 0;
  for (const { type, table } of SYNC_TABLES) {
    const local = readLocal(table);
    const added: SyncRow[] = [];
    for (const record of records) {
      if (record.type !== type) continue;
      const row = fromRecord(table, record);
      const mine = local.get(row.id);
      if (!mine) {
        local.set(row.id, row);
        added.push(uploaded ? row : { ...row, uploadedRevision: 0 });
      } else if (mine.revision < row.revision) {
        const { id, uploadedRevision, ...values } = row;
        db.update(table).set((uploaded ? { ...values, uploadedRevision } : values) as never).where(eq(table.id, id)).run();
        changed++;
      } else if (uploaded) {
        markSeen(type, table, mine, row);
      }
    }
    for (let i = 0; i < added.length; i += CHUNK) db.insert(table).values(added.slice(i, i + CHUNK) as never).run();
    changed += added.length;
  }
  return changed;
}

/**
 * 이 휴대폰의 것을 남기고 서버가 가진 revision 을 적는다. 내용이 다르면 서버보다 크게 올려 다음에 올라가게 한다.
 * 백업에서 돌아온 휴대폰은 revision 이 서버와 같거나 작아도 내용이 다를 수 있다.
 */
function markSeen(type: SyncType, table: SyncTable, mine: SyncRow, theirs: SyncRow): void {
  const content = (row: SyncRow) => JSON.stringify([row.deleted, toRecord(type, row).data]);
  const least = theirs.revision + (content(mine) === content(theirs) ? 0 : 1);
  db.update(table)
    .set({ revision: Math.max(mine.revision, least), uploadedRevision: theirs.revision })
    .where(eq(table.id, mine.id))
    .run();
}
