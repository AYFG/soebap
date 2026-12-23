import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { localDate } from './format';

type Today = {
  today: string;
  /** 화면을 열었거나 날짜가 바뀐 것을 안 시각 */
  since: number;
};

export const startToday = (now = Date.now()): Today => ({ today: localDate(now), since: now });

/** 자정이 지나거나 앱으로 돌아왔을 때 날짜가 바뀌었으면 알린다. */
export function watchToday(from: string, onChange: (next: Today) => void): () => void {
  let today = from;
  let timer: ReturnType<typeof setTimeout>;
  const check = () => {
    const next = startToday();
    if (next.today !== today) {
      today = next.today;
      onChange(next);
    }
    clearTimeout(timer);
    timer = setTimeout(check, new Date(next.since).setHours(24, 0, 0, 0) - next.since);
  };
  check();
  const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
  return () => {
    clearTimeout(timer);
    sub.remove();
  };
}

/** 오늘 날짜. 화면을 켜 둔 채 날짜가 바뀌면 따라 바뀐다. */
export function useToday(): Today {
  const [state, setState] = useState(() => startToday());
  const [from] = useState(state.today);
  useEffect(() => watchToday(from, setState), [from]);
  return state;
}
