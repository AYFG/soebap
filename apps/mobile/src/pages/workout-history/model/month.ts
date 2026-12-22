import { addDays } from '@/shared/lib';

/** 'YYYY-MM' 을 몇 달 옮긴다. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** 일요일부터 시작하는 달력. 그 달이 아닌 자리는 null */
export function monthWeeks(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const blank = new Date(`${first}T00:00:00Z`).getUTCDay();
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const days: (string | null)[] = Array<null>(blank).fill(null);
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);
  while (days.length % 7 !== 0) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
}
