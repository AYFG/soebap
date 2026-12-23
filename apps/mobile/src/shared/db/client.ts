import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { openDatabaseSync } from 'expo-sqlite';

import migrations from './migrations/migrations';
import * as schema from './schema';

export const DATABASE_NAME = 'soebap.db';

const sqlite = openDatabaseSync(DATABASE_NAME, { enableChangeListener: true });
sqlite.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

export const db = drizzle(sqlite, { schema });

export async function migrateDatabase(): Promise<void> {
  // 표를 새로 만들어 바꾸는 동안 딸린 기록이 외래 키에 걸리지 않게 끈다. 트랜잭션 안에서는 끌 수 없다.
  sqlite.execSync('PRAGMA foreign_keys = OFF');
  try {
    await migrate(db, migrations);
  } finally {
    sqlite.execSync('PRAGMA foreign_keys = ON');
  }
}
