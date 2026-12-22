import { getConnection, setImportStep, setRevoked } from '@/entities/server-connection';
import { applySnapshot } from '@/entities/sync-record';
import { ApiError, readSnapshot, type SyncRecord } from '@/shared/api';

/**
 * 서버의 기록을 모두 받은 다음 한 번에 저장한다. 중간에 끊기면 아무것도 바뀌지 않는다.
 * @returns 받은 기록 수
 */
export async function restoreFromServer(onProgress: (count: number) => void): Promise<number> {
  const connection = getConnection();
  if (!connection) return 0;
  const { server } = connection;
  const changed = () => getConnection()?.server.token !== server.token;
  const records: SyncRecord[] = [];
  try {
    let cursor: string | undefined;
    do {
      const page = await readSnapshot(server, { cursor });
      records.push(...page.items);
      onProgress(records.length);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
  } catch (error) {
    if (!changed() && error instanceof ApiError && error.code === 'UNAUTHORIZED') setRevoked();
    throw error;
  }
  if (changed()) return 0;
  applySnapshot(records);
  setImportStep(null);
  return records.length;
}

/** 서버의 기록을 두고 이 휴대폰의 기록만 올린다. */
export const skipRestore = (): void => setImportStep(null);
