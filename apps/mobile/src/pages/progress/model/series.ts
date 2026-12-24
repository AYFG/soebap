import { average7d, type DailyWeight } from '@/entities/body-weight';
import { paceValue, type Cardio, type CardioKind } from '@/entities/cardio';
import type { Exercise } from '@/entities/exercise';
import { bestOneRepMax, totalVolume, type DatedSet } from '@/entities/workout-set';
import { addDays } from '@/shared/lib';

export type Point = { date: string; value: number };

export const PERIODS = [
  { days: 28, label: '4주' },
  { days: 84, label: '12주' },
  { days: 365, label: '1년' },
] as const;
export type PeriodDays = (typeof PERIODS)[number]['days'];

/** 늘고 준 값을 견줄 기간. docs/product.md 의 '12주 전과의 차이' */
const COMPARE_DAYS = 84;

export const within = <T extends { date: string }>(points: readonly T[], from: string): T[] => points.filter((p) => p.date >= from);

const groupByDate = <T extends { date: string }>(rows: readonly T[]): Map<string, T[]> => {
  const days = new Map<string, T[]>();
  for (const row of rows) {
    const day = days.get(row.date);
    if (day) day.push(row);
    else days.set(row.date, [row]);
  }
  return days;
};

const daily = <T extends { date: string }>(rows: readonly T[], valueOf: (rows: T[], date: string) => number | null): Point[] =>
  [...groupByDate(rows)].flatMap(([date, own]) => {
    const value = valueOf(own, date);
    return value === null ? [] : [{ date, value }];
  });

/** 잰 날마다의 7일 평균. weights 는 날짜순 */
export const averageSeries = (weights: readonly DailyWeight[]): Point[] =>
  weights.map(({ date }, i) => ({ date, value: average7d(weights.slice(Math.max(0, i - 6), i + 1), date)! }));

export type ExerciseSeries = { oneRepMax: Point[]; volume: Point[] };

/** 날짜마다 그날의 추정 1RM 과 볼륨 합계 */
export function exerciseSeries(
  exercise: Pick<Exercise, 'equipment' | 'bodyPart'>,
  sets: readonly DatedSet[],
  weights: readonly DailyWeight[],
): ExerciseSeries {
  const { equipment, bodyPart } = exercise;
  const calc = (own: DatedSet[], date: string) => {
    const bodyWeightAvgKg = equipment === 'BODYWEIGHT' ? average7d(weights, date) : null;
    return own.map((s) => ({ ...s, equipment, bodyPart, bodyWeightAvgKg }));
  };
  return {
    oneRepMax: daily(sets, (own, date) => bestOneRepMax(calc(own, date))),
    // 체중을 몰라 계산하지 못한 날은 0 이 아니라 비운다.
    volume: daily(sets, (own, date) => totalVolume(calc(own, date)) || null),
  };
}

export type CardioSeries = { pace: Point[]; distance: Point[]; duration: Point[]; speedLevel: Point[]; resistance: Point[] };

const sum = (rows: readonly Cardio[], field: 'durationSeconds' | 'distanceMeters') => rows.reduce((n, r) => n + (r[field] ?? 0), 0);

/** 하루에 여러 번 했으면 시간과 거리는 더하고, 페이스는 거리를 적은 것만으로 계산하고, 속도와 저항은 가장 높은 것을 쓴다. */
export function cardioSeries(kind: CardioKind, rows: readonly Cardio[]): CardioSeries {
  const measured = rows.filter((r) => r.distanceMeters);
  const highest = (field: 'speedLevel' | 'resistance') =>
    daily(rows.filter((r) => r[field]), (own) => Math.max(...own.map((r) => r[field] ?? 0)));
  return {
    pace: daily(measured, (own) => paceValue(kind, { durationSeconds: sum(own, 'durationSeconds'), distanceMeters: sum(own, 'distanceMeters') })),
    distance: daily(measured, (own) => sum(own, 'distanceMeters') / 1000),
    duration: daily(rows, (own) => sum(own, 'durationSeconds')),
    speedLevel: highest('speedLevel'),
    resistance: highest('resistance'),
  };
}

export type Change = { latest: Point; /** 12주 전 기록이 없으면 null */ delta: number | null };

/** 가장 최근 값과, 12주 전까지의 마지막 값에서 얼마나 바뀌었는지 */
export function changeOf(points: readonly Point[], today: string): Change | null {
  const latest = points.at(-1);
  if (!latest) return null;
  const base = points.filter((p) => p.date <= addDays(today, -COMPARE_DAYS)).at(-1);
  return { latest, delta: base ? latest.value - base.value : null };
}
