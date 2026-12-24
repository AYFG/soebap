import { schema } from '@/shared/db';
import { formatClock } from '@/shared/lib';

export type Cardio = typeof schema.workoutCardio.$inferSelect;
export type CardioKind = Cardio['kind'];
export type CardioValues = Pick<Cardio, 'durationSeconds' | 'distanceMeters' | 'speedLevel' | 'incline' | 'resistance'>;
export type CardioField = keyof CardioValues;

export const CARDIO_KINDS = schema.CARDIO_KINDS;

export const CARDIO_KIND_LABELS: Record<CardioKind, string> = {
  TREADMILL: '러닝머신',
  OUTDOOR_RUN: '야외 달리기',
  CYCLE: '사이클',
  ROWING: '로잉머신',
  STAIR_CLIMBER: '천국의 계단',
};

/** 시간과 함께 크게 보여줄 값과 추가로 적는 값. docs/product.md 의 유산소 표 */
export const CARDIO_FIELDS: Record<
  CardioKind,
  { main: 'distanceMeters' | 'speedLevel' | 'resistance'; extra: 'distanceMeters' | 'incline' | 'resistance' | null }
> = {
  TREADMILL: { main: 'distanceMeters', extra: 'incline' },
  OUTDOOR_RUN: { main: 'distanceMeters', extra: null },
  CYCLE: { main: 'resistance', extra: 'distanceMeters' },
  ROWING: { main: 'distanceMeters', extra: 'resistance' },
  STAIR_CLIMBER: { main: 'speedLevel', extra: null },
};

/** 그 종류에서 쓰지 않는 값과 0 은 비운다. */
export function normalizeCardio(kind: CardioKind, v: CardioValues): CardioValues {
  const { main, extra } = CARDIO_FIELDS[kind];
  const keep = (field: CardioField) => ((main === field || extra === field) && v[field] ? v[field] : null);
  return {
    durationSeconds: v.durationSeconds,
    distanceMeters: keep('distanceMeters'),
    speedLevel: keep('speedLevel'),
    incline: keep('incline'),
    resistance: keep('resistance'),
  };
}

/** 거리를 재는 종류는 거리가 있어야 페이스와 성장을 볼 수 있다. */
export const needsDistance = (kind: CardioKind, v: Pick<CardioValues, 'distanceMeters'>): boolean =>
  CARDIO_FIELDS[kind].main === 'distanceMeters' && !v.distanceMeters;

/** 자동 계산한 값. 달리기는 1km당 초, 로잉은 500m당 초, 사이클은 시속(km). 계산할 수 없으면 null */
export function paceValue(kind: CardioKind, { durationSeconds, distanceMeters }: Pick<CardioValues, 'durationSeconds' | 'distanceMeters'>): number | null {
  if (kind === 'STAIR_CLIMBER' || !distanceMeters || durationSeconds <= 0) return null;
  if (kind === 'CYCLE') return (distanceMeters / durationSeconds) * 3.6;
  return (durationSeconds * (kind === 'ROWING' ? 500 : 1000)) / distanceMeters;
}

export const PACE_UNITS: Record<CardioKind, string> = {
  TREADMILL: ' /km',
  OUTDOOR_RUN: ' /km',
  CYCLE: 'km/h',
  ROWING: ' /500m',
  STAIR_CLIMBER: '',
};

export function formatPace(kind: CardioKind, value: number): string {
  if (kind === 'CYCLE') return `시속 ${value.toFixed(1)}km`;
  return `${formatClock(Math.round(value))}${PACE_UNITS[kind]}`;
}

export function cardioPace(kind: CardioKind, values: CardioValues): string | null {
  const value = paceValue(kind, values);
  return value === null ? null : formatPace(kind, value);
}

export const formatKm = (meters: number) => String(Math.round(meters / 10) / 100);

/** 러닝머신은 거리 대신 화면에 나오는 속도로도 적는다. 저장은 거리로만 한다. */
export const metersAtSpeed = (kmh: number, seconds: number) => Math.round((kmh * 1000 * seconds) / 3600);

export const speedKmh = ({ durationSeconds, distanceMeters }: Pick<CardioValues, 'durationSeconds' | 'distanceMeters'>): number =>
  distanceMeters && durationSeconds > 0 ? Math.round((distanceMeters / durationSeconds) * 36) / 10 : 0;

/** 한 줄 요약. 예: 30:00 · 5km · 6:00 /km */
export function describeCardio(c: CardioValues & { kind: CardioKind }): string {
  return [
    formatClock(c.durationSeconds),
    c.distanceMeters ? `${formatKm(c.distanceMeters)}km` : null,
    c.speedLevel ? `속도 ${c.speedLevel}` : null,
    c.incline ? `경사 ${c.incline}` : null,
    c.resistance ? `저항 ${c.resistance}` : null,
    cardioPace(c.kind, c),
  ]
    .filter(Boolean)
    .join(' · ');
}
