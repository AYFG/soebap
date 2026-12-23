import { and, eq, inArray, notInArray } from 'drizzle-orm';

import type { SyncRecord } from '@/shared/api';
import { db, schema, SYNC_TABLES, transact } from '@/shared/db';

import { fromRecord, type SyncRow } from '../model/convert';

const { workoutExercise, workoutRoutineExercise, workoutSessionExercise } = schema;

/** 서버에서 받은 기록을 합친다. 받은 것은 이미 올린 것으로 적는다. */
export const applySnapshot = (records: readonly SyncRecord[]): void => void merge(records, true);

/** 파일의 기록을 합친다. 서버에는 없을 수 있으므로 새로 들어온 것은 올릴 기록이 된다. 넣거나 바꾼 수를 돌려준다. */
export const mergeRecords = (records: readonly SyncRecord[]): number => merge(records, false);

const CHUNK = 50;

/**
 * 이 휴대폰의 기록과 합친다. 같은 id 는 revision 이 큰 쪽을 남긴다.
 * 받은 순서(상위 데이터부터)대로 넣고, 하나라도 실패하면 모두 되돌린다.
 */
function merge(records: readonly SyncRecord[], uploaded: boolean): number {
  return transact(() => {
    removeUnusedDuplicates(records);
    // 모르는 종류를 조용히 버리면 기록이 빠진 것을 알 수 없다.
    const unknown = records.find((r) => !SYNC_TABLES.some((t) => t.type === r.type));
    if (unknown) throw new Error(`앱이 모르는 기록입니다: ${unknown.type}`);
    let changed = 0;
    for (const { type, table } of SYNC_TABLES) {
      const local = new Map(db.select({ id: table.id, revision: table.revision }).from(table).all().map((r) => [r.id, r.revision]));
      const added: SyncRow[] = [];
      for (const record of records) {
        if (record.type !== type) continue;
        const row = fromRecord(table, record);
        const revision = local.get(row.id);
        if (revision === undefined) {
          local.set(row.id, row.revision);
          added.push(uploaded ? row : { ...row, uploadedRevision: 0 });
        } else if (revision < row.revision) {
          const { id, uploadedRevision, ...values } = row;
          db.update(table).set((uploaded ? { ...values, uploadedRevision } : values) as never).where(eq(table.id, id)).run();
          changed++;
        } else if (uploaded) {
          // 이 휴대폰의 것이 같거나 새것이다. 새것이면 다음에 올라간다.
          db.update(table).set({ uploadedRevision: row.revision }).where(eq(table.id, row.id)).run();
        }
      }
      for (let i = 0; i < added.length; i += CHUNK) db.insert(table).values(added.slice(i, i + CHUNK) as never).run();
      changed += added.length;
    }
    return changed;
  });
}

/** 새 휴대폰이 스스로 만든 기본 종목은 받은 종목과 이름이 겹치므로, 아직 쓰지 않은 것만 없앤다. */
function removeUnusedDuplicates(records: readonly SyncRecord[]): void {
  const incoming = records.filter((r) => r.type === 'workout_exercise');
  const [ids, names] = [new Set(incoming.map((r) => r.id)), new Set(incoming.map((r) => (r.data as { name: string }).name))];
  const duplicates = db
    .select()
    .from(workoutExercise)
    .all()
    .filter((e) => !ids.has(e.id) && names.has(e.name))
    .map((e) => e.id);
  if (duplicates.length === 0) return;
  db.delete(workoutExercise)
    .where(
      and(
        inArray(workoutExercise.id, duplicates),
        notInArray(workoutExercise.id, db.select({ id: workoutRoutineExercise.exerciseId }).from(workoutRoutineExercise)),
        notInArray(workoutExercise.id, db.select({ id: workoutSessionExercise.exerciseId }).from(workoutSessionExercise)),
      ),
    )
    .run();
}
