import { useEffect, useState } from 'react';

import { seedExercises } from '@/entities/exercise';
import { migrateDatabase, watchDatabase } from '@/shared/db';

/** 테이블을 최신으로 맞추고 기본 종목을 넣는다. 끝나기 전에는 화면을 그리지 않는다. */
export function useDatabase(): { ready: boolean; error: Error | null } {
  const [state, setState] = useState<{ ready: boolean; error: Error | null }>({ ready: false, error: null });
  useEffect(() => {
    let unwatch: (() => void) | undefined;
    let cancelled = false;
    migrateDatabase()
      .then(() => {
        seedExercises();
        if (cancelled) return;
        unwatch = watchDatabase();
        setState({ ready: true, error: null });
      })
      .catch((error: Error) => setState({ ready: false, error }));
    return () => {
      cancelled = true;
      unwatch?.();
    };
  }, []);
  return state;
}
