const pad = (n: number) => String(n).padStart(2, '0');

/** 90 → '1:30', 3725 → '1:02:05' */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** 62.5 → '62.5', 60 → '60'. 맨몸 종목(signed)은 '+10', '−20', '0' */
export function formatWeight(kg: number, signed = false): string {
  const abs = String(Math.round(Math.abs(kg) * 100) / 100);
  if (kg < 0) return `−${abs}`;
  return signed && kg > 0 ? `+${abs}` : abs;
}

/** 72 → '72.0'. 체중처럼 0.1 단위로 보는 값 */
export const formatKg1 = (kg: number): string => (Math.round(kg * 10) / 10).toFixed(1);

/** 1250 → '1,250' */
export function formatVolume(kg: number): string {
  return String(Math.round(kg)).replace(/\B(?=(\d{3})+$)/g, ',');
}

/** 휴대폰 기준 날짜. YYYY-MM-DD */
export function localDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 0 → 'A', 25 → 'Z', 26 → 'AA' */
export function routineLetter(index: number): string {
  const rest = Math.floor(index / 26);
  return (rest > 0 ? routineLetter(rest - 1) : '') + String.fromCharCode(65 + (index % 26));
}

/** '2030-01-01' 에서 며칠 옮긴 날짜 */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** '2030-01-01' → '1월 1일 화' */
export function formatDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${WEEKDAYS[d.getUTCDay()]}`;
}

/** '34.5MB'. 1MB 보다 작으면 KB */
export const formatBytes = (bytes: number): string =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)}GB` : bytes >= 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)}MB` : `${Math.ceil(bytes / 1024)}KB`;
