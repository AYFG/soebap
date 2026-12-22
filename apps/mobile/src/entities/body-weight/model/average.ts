export type DailyWeight = { date: string; weightKg: number };

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/** 기준일을 포함한 최근 7일 가운데 기록한 날만의 평균. 기록이 없으면 null. */
export function average7d(records: readonly DailyWeight[], asOf: string): number | null {
  const end = dayNumber(asOf);
  const recent = records.filter((r) => {
    const age = end - dayNumber(r.date);
    return age >= 0 && age < 7;
  });
  return recent.length === 0 ? null : recent.reduce((sum, r) => sum + r.weightKg, 0) / recent.length;
}
