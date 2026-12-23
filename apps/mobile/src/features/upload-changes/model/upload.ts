import { create } from 'zustand';

import { getConnection, isSyncPaused, setImportStep, setLastUploadedAt, setRevoked } from '@/entities/server-connection';
import { listPending, markUploaded, readRecords } from '@/entities/sync-record';
import { ApiError, readSnapshot, uploadChanges } from '@/shared/api';

/** 500개까지 보낼 수 있지만, 느린 서버에서도 제한 시간 안에 끝나게 나눈다. */
const BATCH = 100;

type UploadState = { running: boolean; error: unknown };

export const useUploadState = create<UploadState>(() => ({ running: false, error: null }));

let current: Promise<void> | null = null;
let again = false;

/**
 * 바뀐 기록을 서버에 올린다. 연결하지 않았거나 가져올지 정하지 않았으면 아무것도 하지 않는다.
 * 이미 올리는 중이면 끝난 뒤 한 번 더 확인한다. 실패는 상태에 남기고 던지지 않는다.
 * @param retryRejected 서버가 거절한 기록도 고치지 않은 채 다시 보낸다
 */
export function upload({ retryRejected }: { retryRejected: boolean }): Promise<void> {
  if (current) {
    again = true;
    return current;
  }
  current = run(retryRejected).finally(() => {
    current = null;
  });
  return current;
}

async function run(retryRejected: boolean): Promise<void> {
  useUploadState.setState({ running: true });
  let error: unknown = null;
  let retry = retryRejected;
  do {
    again = false;
    const server = getConnection()?.server;
    try {
      await send(retry);
      error = null;
    } catch (e) {
      // 그 사이 새로 연결했으면 이전 연결의 실패는 상관없다.
      const same = getConnection()?.server.token === server?.token;
      if (same && e instanceof ApiError && e.code === 'UNAUTHORIZED') setRevoked();
      error = same ? e : null;
    }
    retry = false;
  } while (again);
  useUploadState.setState({ running: false, error });
}

async function send(retryRejected: boolean): Promise<void> {
  const connection = getConnection();
  if (!connection || connection.revoked || isSyncPaused()) return;
  const { server } = connection;
  // 올리는 사이에 연결을 끊거나 다른 서버로 바꾸거나 서버의 기록을 지우면 그 결과를 적지 않는다.
  const changed = () => isSyncPaused() || getConnection()?.server.token !== server.token;

  if (connection.importStep === 'CHECK') {
    const { items } = await readSnapshot(server, { limit: 1 });
    if (changed()) return;
    setImportStep(items.length > 0 ? 'ASK' : null);
    if (items.length > 0) return;
  } else if (connection.importStep === 'ASK') {
    return;
  }

  const pending = listPending({ skipRejected: !retryRejected });
  for (let i = 0; i < pending.length; i += BATCH) {
    const { applied, rejected } = await uploadChanges(server, readRecords(pending.slice(i, i + BATCH)));
    if (changed()) return;
    markUploaded(applied, rejected);
    setLastUploadedAt(Date.now());
  }
}
