import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** 주기마다 갱신되는 지금 시각. 화면이 다시 켜지면 바로 갱신한다. */
export function useNow(intervalMs: number, enabled = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, intervalMs);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && tick());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [intervalMs, enabled]);
  return now;
}
