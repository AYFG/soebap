import { getTableName } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/sqlite-core';

import type { SyncRecord } from '@/shared/api';
import { db, SYNC_TABLES } from '@/shared/db';

import { ArchiveError } from '../model/archive';

/** 기록이 가리키는 상위 기록이 파일에도 이 휴대폰에도 없으면 망가진 파일이다. */
export function checkReferences(records: readonly SyncRecord[]): void {
  const known = new Map<string, Set<string>>(SYNC_TABLES.map(({ table }) => [getTableName(table), new Set(db.select({ id: table.id }).from(table).all().map((r) => r.id))]));
  for (const { type, table } of SYNC_TABLES) for (const r of records) if (r.type === type) known.get(getTableName(table))!.add(r.id);
  for (const { type, table } of SYNC_TABLES) {
    const parents = getTableConfig(table).foreignKeys.map((key) => {
      const { columns, foreignTable } = key.reference();
      const field = Object.entries(table).find(([, column]) => column === columns[0])![0];
      return { field, ids: known.get(getTableName(foreignTable))! };
    });
    for (const r of records) {
      if (r.type !== type) continue;
      for (const { field, ids } of parents) {
        const id = (r.data as Record<string, unknown>)[field] ?? null;
        if (id !== null && !ids.has(id as string)) throw new ArchiveError('INVALID', `${type}.${field} 가 가리키는 기록이 없습니다`);
      }
    }
  }
}
