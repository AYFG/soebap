import { localDate } from '@/shared/lib';

/** 숫자만 적어도 시각으로 보이게 한다. '830' 은 '8:30', '0830' 은 '08:30' */
export function formatTimeInput(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 4);
  return digits.length < 3 ? digits : `${digits.slice(0, -2)}:${digits.slice(-2)}`;
}

/** 저장된 시각을 '08:30' 으로. 모르면 빈 글자 */
export function timeText(ms: number | null): string {
  if (ms === null) return '';
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 그날의 먹은 시각. 비우면 모르는 것(null)이고, 시각이 아니거나 지금보다 뒤면 까닭을 돌려준다. */
export function parseEatenAt(date: string, text: string, now = Date.now()): { eatenAt: number | null } | { error: string } {
  if (text === '') return { eatenAt: null };
  const m = /^(\d{1,2}):(\d{2})$/.exec(text);
  const [hour, minute] = [Number(m?.[1]), Number(m?.[2])];
  if (!m || hour > 23 || minute > 59) return { error: '시각은 0830처럼 숫자로 적으세요.' };
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number];
  const eatenAt = new Date(y, mo - 1, d, hour, minute).getTime();
  if (date >= localDate(now) && eatenAt > now) return { error: '아직 오지 않은 시각입니다. 고치거나 비우세요.' };
  return { eatenAt };
}
