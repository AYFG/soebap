import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** 주기마다 갱신되는 지금 시각. until 이 지나면 멈추고, 화면이 다시 켜지면 바로 갱신한다. */
export function useNow(intervalMs: number, until = Infinity): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (Date.now() >= until) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= until) clearInterval(timer);
    };
    const timer = setInterval(tick, intervalMs);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && tick());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [intervalMs, until]);
  return now;
}
