import { eq, sql } from 'drizzle-orm';

import { uuidv7 } from '@/shared/lib/uuid';

import { db } from './client';
import type * as schema from './schema';

type SyncTable =
  | typeof schema.workoutExercise
  | typeof schema.workoutRoutine
  | typeof schema.workoutRoutineExercise
  | typeof schema.workoutSession
  | typeof schema.workoutSessionExercise
  | typeof schema.workoutSet
  | typeof schema.workoutCardio
  | typeof schema.bodyWeight;

type SyncKey = 'id' | 'revision' | 'deleted' | 'uploadedRevision';

/** 새 줄을 만들고 id 를 돌려준다. */
export function insertRow<T extends SyncTable>(table: T, values: Omit<T['$inferInsert'], SyncKey>): string {
  const id = uuidv7();
  db.insert(table)
    .values({ ...values, id } as never)
    .run();
  return id;
}

/** 고칠 때마다 revision 을 1 올린다. 동기화하는 테이블은 반드시 이 함수로 고친다. */
export function updateRow<T extends SyncTable>(
  table: T,
  id: string,
  values: Partial<Omit<T['$inferSelect'], 'id' | 'revision' | 'uploadedRevision'>>,
): void {
  db.update(table)
    .set({ ...values, revision: sql`${table.revision} + 1` } as never)
    .where(eq(table.id, id))
    .run();
}

let depth = 0;

/** 여러 줄을 한 번에 저장한다. 안에서 다시 불러도 바깥 트랜잭션 하나로 묶인다. */
export function transact<R>(work: () => R): R {
  if (depth > 0) return work();
  return db.transaction(() => {
    depth++;
    try {
      return work();
    } finally {
      depth--;
    }
  });
}
