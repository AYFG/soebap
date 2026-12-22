import { QueryClient } from '@tanstack/react-query';
import { addDatabaseChangeListener } from 'expo-sqlite';

// 휴대폰 안의 DB 만 읽으므로 네트워크와 상관없이 실행하고, 테이블이 바뀔 때만 다시 읽는다.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { networkMode: 'always', staleTime: Infinity, gcTime: 60_000, retry: false },
    mutations: { networkMode: 'always', retry: false },
  },
});

/** 바뀐 테이블을 모아 delayMs 뒤에 한 번 알린다. 그 사이 또 바뀌면 함께 알린다. */
export function watchTables(onChange: (tables: ReadonlySet<string>) => void, delayMs = 0): () => void {
  const changed = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sub = addDatabaseChangeListener(({ tableName }) => {
    changed.add(tableName);
    timer ??= setTimeout(() => {
      const tables = new Set(changed);
      changed.clear();
      timer = undefined;
      onChange(tables);
    }, delayMs);
  });
  return () => {
    sub.remove();
    clearTimeout(timer);
  };
}

/** 쿼리의 meta.tables 에 적힌 테이블이 바뀌면 그 쿼리를 다시 읽는다. */
export const watchDatabase = () =>
  watchTables((tables) => {
    void queryClient.invalidateQueries({
      predicate: (q) => ((q.meta?.tables as string[] | undefined) ?? []).some((t) => tables.has(t)),
    });
  });
