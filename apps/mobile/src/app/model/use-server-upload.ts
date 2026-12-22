import * as Network from 'expo-network';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { SYNC_TABLE_NAMES } from '@/entities/sync-record';
import { getActiveWorkout } from '@/entities/workout';
import { upload } from '@/features/upload-changes';
import { watchTables } from '@/shared/db';

/** 이어서 고치는 것을 한 번에 보내려고 기다리는 시간 */
const SETTLE_MS = 5000;

/** 앱을 열 때, 통신이 돌아올 때, 기록을 저장했을 때 바뀐 기록을 올린다. 운동 기록은 운동이 끝나면 올린다. */
export function useServerUpload(): void {
  useEffect(() => {
    void upload({ retryRejected: true });
    const unwatch = watchTables((tables) => {
      if (SYNC_TABLE_NAMES.some((t) => tables.has(t)) && !getActiveWorkout()) void upload({ retryRejected: false });
    }, SETTLE_MS);
    const app = AppState.addEventListener('change', (state) => state === 'active' && void upload({ retryRejected: true }));
    let online = true;
    const network = Network.addNetworkStateListener(({ isConnected }) => {
      if (isConnected && !online) void upload({ retryRejected: true });
      online = !!isConnected;
    });
    return () => {
      unwatch();
      app.remove();
      network.remove();
    };
  }, []);
}
