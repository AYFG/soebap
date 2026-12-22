import { and, eq, inArray, notInArray } from 'drizzle-orm';

import type { SyncRecord } from '@/shared/api';
import { db, schema, SYNC_TABLES, transact } from '@/shared/db';

import { fromRecord, type SyncRow } from '../model/convert';

const { workoutExercise, workoutRoutineExercise, workoutSessionExercise } = schema;

/**
 * 서버에서 받은 기록을 이 휴대폰의 기록과 합친다. 같은 id 는 revision 이 큰 쪽을 남긴다.
 * 받은 순서(상위 데이터부터)대로 넣고, 하나라도 실패하면 모두 되돌린다.
 */
export function applySnapshot(records: readonly SyncRecord[]): void {
  transact(() => {
    removeUnusedDuplicates(records);
    for (const record of records) {
      const table = SYNC_TABLES.find((t) => t.type === record.type)?.table;
      // 모르는 종류를 조용히 버리면 기록이 빠진 것을 알 수 없다.
      if (!table) throw new Error(`앱이 모르는 기록입니다: ${record.type}`);
      const row = fromRecord(table, record);
      const local = db.select({ revision: table.revision }).from(table).where(eq(table.id, row.id)).get();
      if (!local) {
        db.insert(table).values(row as never).run();
      } else if (local.revision < row.revision) {
        const { id, ...values } = row;
        db.update(table).set(values as never).where(eq(table.id, id)).run();
      } else {
        // 이 휴대폰의 것이 같거나 새것이다. 새것이면 다음에 올라간다.
        db.update(table).set({ uploadedRevision: row.revision }).where(eq(table.id, row.id)).run();
      }
    }
  });
}

/** 새 휴대폰이 스스로 만든 기본 종목은 받은 종목과 겹치므로, 아직 쓰지 않은 것만 없앤다. */
function removeUnusedDuplicates(records: readonly SyncRecord[]): void {
  const key = (e: Pick<SyncRow, 'name' | 'bodyPart' | 'equipment'>) => `${e.name}/${e.bodyPart}/${e.equipment}`;
  const incoming = records.filter((r) => r.type === 'workout_exercise');
  const [ids, keys] = [new Set(incoming.map((r) => r.id)), new Set(incoming.map((r) => key(r.data as never)))];
  const duplicates = db
    .select()
    .from(workoutExercise)
    .all()
    .filter((e) => !ids.has(e.id) && keys.has(key(e)))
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
