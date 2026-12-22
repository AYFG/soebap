import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

// 테스트에서 expo-sqlite 대신 쓰는 메모리 DB. drizzle 이 부르는 함수만 옮겨 둔다.
export function openDatabaseSync() {
  const db = new DatabaseSync(':memory:');
  return {
    execSync: (sql: string) => db.exec(sql),
    prepareSync(sql: string) {
      const run = (params: SQLInputValue[], raw: boolean) => {
        const stmt = db.prepare(sql);
        stmt.setReturnArrays(raw);
        if (stmt.columns().length > 0) {
          const rows = stmt.all(...params);
          return { changes: 0, lastInsertRowId: 0, getAllSync: () => rows, getFirstSync: () => rows[0] ?? null };
        }
        const { changes, lastInsertRowid } = stmt.run(...params);
        return { changes, lastInsertRowId: lastInsertRowid, getAllSync: () => [], getFirstSync: () => null };
      };
      return {
        executeSync: (params: SQLInputValue[]) => run(params, false),
        executeForRawResultSync: (params: SQLInputValue[]) => run(params, true),
      };
    },
  };
}

export const addDatabaseChangeListener = () => ({ remove() {} });
