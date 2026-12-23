import { queryOptions } from '@tanstack/react-query';
import { eq, inArray } from 'drizzle-orm';
import * as SecureStore from 'expo-secure-store';

import type { Server } from '@/shared/api';
import { db, queryClient, schema } from '@/shared/db';

const table = schema.localSetting;
const SECRET = 'server';
const LAST_UPLOADED_AT = 'serverLastUploadedAt';
const REVOKED = 'serverRevoked';
const IMPORT = 'serverImport';
const ERASE = 'serverErase';

/**
 * 등록한 뒤 서버의 기록을 가져올지 정하는 단계. 정하기 전에는 올리지 않는다.
 * CHECK: 기록이 있는지 아직 확인하지 못함, ASK: 기록이 있어 사용자가 골라야 함
 */
export type ImportStep = 'CHECK' | 'ASK';

export type Connection = {
  server: Server;
  lastUploadedAt: number | null;
  /** 다른 휴대폰을 등록해 이 휴대폰의 토큰이 중지됨 */
  revoked: boolean;
  importStep: ImportStep | null;
  /** 서버의 기록을 지우라고 보냈지만 지웠다는 답을 받지 못함 */
  eraseAsked: boolean;
};

const read = (key: string): string | null => db.select().from(table).where(eq(table.key, key)).get()?.value ?? null;

function write(key: string, value: string | null): void {
  if (value === null) db.delete(table).where(eq(table.key, key)).run();
  else db.insert(table).values({ key, value }).onConflictDoUpdate({ target: table.key, set: { value } }).run();
}

/** 주소와 토큰은 휴대폰의 보안 저장소에, 나머지 상태는 DB 에 둔다. */
export function getConnection(): Connection | null {
  const secret = SecureStore.getItem(SECRET);
  if (!secret) return null;
  const lastUploadedAt = read(LAST_UPLOADED_AT);
  return {
    server: JSON.parse(secret) as Server,
    lastUploadedAt: lastUploadedAt === null ? null : Number(lastUploadedAt),
    revoked: read(REVOKED) !== null,
    importStep: read(IMPORT) as ImportStep | null,
    eraseAsked: read(ERASE) !== null,
  };
}

const refresh = () => void queryClient.invalidateQueries({ queryKey: connectionQuery.queryKey });

export function saveConnection(server: Server): void {
  clearState();
  write(IMPORT, 'CHECK');
  SecureStore.setItem(SECRET, JSON.stringify(server));
  refresh();
}

/** 연결을 끊는다. 서버를 부르지 않고 토큰만 지운다. */
export async function forgetConnection(): Promise<void> {
  await SecureStore.deleteItemAsync(SECRET);
  clearState();
  refresh();
}

const clearState = () => db.delete(table).where(inArray(table.key, [LAST_UPLOADED_AT, REVOKED, IMPORT, ERASE])).run();

export const setImportStep = (step: ImportStep | null): void => write(IMPORT, step);
export const setLastUploadedAt = (at: number): void => write(LAST_UPLOADED_AT, String(at));
export const setRevoked = (): void => write(REVOKED, 'yes');
export const setEraseAsked = (asked: boolean): void => write(ERASE, asked ? 'yes' : null);

let paused = false;
/** 서버의 기록을 지우는 동안 올리지 않게 한다. */
export const pauseSync = (on: boolean): void => void (paused = on);
export const isSyncPaused = (): boolean => paused;

export const connectionQuery = queryOptions({
  queryKey: ['server-connection'],
  queryFn: () => getConnection(),
  meta: { tables: ['local_setting'] },
});
