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

/** 종류마다 크게 보여줄 두 값과 추가로 적는 값. docs/product.md 의 유산소 표 */
export const CARDIO_FIELDS: Record<CardioKind, { main: 'distanceMeters' | 'speedLevel'; extra: 'incline' | 'resistance' | null }> = {
  TREADMILL: { main: 'distanceMeters', extra: 'incline' },
  OUTDOOR_RUN: { main: 'distanceMeters', extra: null },
  CYCLE: { main: 'distanceMeters', extra: 'resistance' },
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

/** 자동 계산. 1km당 시간, 시속, 500m당 시간. 계산할 수 없으면 null */
export function cardioPace(kind: CardioKind, { durationSeconds, distanceMeters }: CardioValues): string | null {
  if (!distanceMeters || durationSeconds <= 0) return null;
  const per = (meters: number) => formatClock(Math.round((durationSeconds * meters) / distanceMeters));
  switch (kind) {
    case 'TREADMILL':
    case 'OUTDOOR_RUN':
      return `${per(1000)} /km`;
    case 'ROWING':
      return `${per(500)} /500m`;
    case 'CYCLE':
      return `시속 ${((distanceMeters / durationSeconds) * 3.6).toFixed(1)}km`;
    case 'STAIR_CLIMBER':
      return null;
  }
}

export const formatKm = (meters: number) => String(Math.round(meters / 10) / 100);

/** 한 줄 요약. 예: 30:00 · 5km · 6:00 /km */
export function describeCardio(c: CardioValues & { kind: CardioKind }): string {
  return [
    formatClock(c.durationSeconds),
    c.distanceMeters ? `${formatKm(c.distanceMeters)}km` : null,
    c.speedLevel ? `${c.speedLevel}단계` : null,
    c.incline ? `경사 ${c.incline}` : null,
    c.resistance ? `저항 ${c.resistance}` : null,
    cardioPace(c.kind, c),
  ]
    .filter(Boolean)
    .join(' · ');
}
