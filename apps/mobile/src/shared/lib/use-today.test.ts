import { AppState } from 'react-native';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { watchToday } from './use-today';

let resume = () => {};
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2030, 0, 1, 23, 50) });
  vi.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, f: (s: string) => void) => {
    resume = () => f('active');
    return { remove: () => (resume = () => {}) };
  }) as never);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('화면을 켜 둔 채 자정이 지나면 바로 오늘이 바뀐다', () => {
  const days: string[] = [];
  const stop = watchToday('2030-01-01', (t) => days.push(t.today));
  vi.advanceTimersByTime(9 * 60_000);
  expect(days).toEqual([]);
  vi.advanceTimersByTime(60_000);
  expect(days).toEqual(['2030-01-02']);
  vi.advanceTimersByTime(24 * 3600_000);
  expect(days).toEqual(['2030-01-02', '2030-01-03']);
  stop();
  vi.advanceTimersByTime(48 * 3600_000);
  expect(days).toHaveLength(2);
});

test('다음 날 아침에 앱으로 돌아오면 오늘이 바뀌고, 같은 날이면 그대로다', () => {
  const seen: unknown[] = [];
  watchToday('2030-01-01', (t) => seen.push(t));
  resume();
  expect(seen).toEqual([]);
  // 앱이 뒤에 있는 동안에는 타이머가 돌지 않는다.
  const morning = new Date(2030, 0, 2, 8, 0).getTime();
  vi.setSystemTime(morning);
  resume();
  expect(seen).toEqual([{ today: '2030-01-02', since: morning }]);
});
