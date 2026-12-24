import { seedExercises } from '@/entities/exercise';
import { forgetConnection, getConnection, pauseSync, setEraseAsked, setRevoked } from '@/entities/server-connection';
import { ApiError, eraseMyData } from '@/shared/api';
import { db, queryClient, schema, SYNC_TABLES, transact } from '@/shared/db';
import { removeTemporaryExports } from '@/shared/files';
import { removeTemporaryPhotos, removeUnusedPhotos } from '@/shared/photos';

/** 요청이 서버에서 끝났는지 알 수 없는 실패 */
const isUncertain = (e: unknown) => !(e instanceof ApiError) || e.status < 400 || e.status >= 500;

/**
 * 서버의 내 기록을 모두 지우고 연결을 끊는다. 지웠다는 답을 받지 못하면 던지고, 휴대폰의 기록은 어느 때도 건드리지 않는다.
 * @param settle 돌고 있는 동기화가 끝나기를 기다린다. 부르는 동안 새 동기화는 시작하지 않는다.
 */
export async function eraseServerRecords(settle: () => Promise<unknown>): Promise<void> {
  pauseSync(true);
  try {
    await settle();
    const connection = getConnection();
    if (!connection) throw new ApiError('UNAUTHORIZED', 401, null);
    const { server, eraseAsked } = connection;
    setEraseAsked(true);
    try {
      await eraseMyData(server);
    } catch (e) {
      // 앞서 보낸 요청이 끝났는지 모르면, 이번에 거절돼도 지우지 못했다고 단정하지 않는다.
      if (!eraseAsked && !isUncertain(e)) setEraseAsked(false);
      if (e instanceof ApiError && e.code === 'UNAUTHORIZED') setRevoked();
      throw e;
    }
    await forgetConnection();
  } finally {
    pauseSync(false);
  }
}

export type EraseTarget = 'PHONE' | 'SERVER' | 'BOTH';

/** 고른 곳의 기록을 지운다. 둘 다면 서버에서 지웠다는 답을 받은 다음에만 휴대폰을 지운다. */
export async function eraseRecords(target: EraseTarget, settle: () => Promise<unknown>): Promise<void> {
  if (target !== 'PHONE') await eraseServerRecords(settle);
  if (target !== 'SERVER') await wipePhone();
}

const { localWorkoutState, localMealPhoto, localQuestion, localSyncRejection, localSetting, localFoodEstimate } = schema;

/**
 * 이 휴대폰의 기록과 설정, 사진을 모두 지워 처음 설치한 상태로 만든다.
 * 지웠다는 표시가 서버로 올라가지 않게 줄을 없애고, 연결도 먼저 끊는다.
 */
export async function wipePhone(): Promise<void> {
  await forgetConnection();
  transact(() => {
    for (const table of [localWorkoutState, localMealPhoto, localQuestion, localSyncRejection, localSetting, localFoodEstimate]) db.delete(table).run();
    for (const { table } of [...SYNC_TABLES].reverse()) db.delete(table).run();
    seedExercises();
  });
  // 조건 없이 지우면 표가 바뀌었다는 알림이 오지 않는다.
  void queryClient.invalidateQueries();
  // 여기서 꺼져도 남은 파일은 앱을 열 때 치운다.
  removeUnusedPhotos(new Set());
  removeTemporaryPhotos();
  removeTemporaryExports();
}
