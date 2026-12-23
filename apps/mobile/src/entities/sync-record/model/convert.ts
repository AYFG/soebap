import { getTableColumns } from 'drizzle-orm';

import type { SyncRecord } from '@/shared/api';
import type { SYNC_TABLES } from '@/shared/db';

export type SyncType = SyncRecord['type'];
type SyncTable = (typeof SYNC_TABLES)[number]['table'];
export type SyncRow = Record<string, unknown> & { id: string; revision: number; deleted: boolean; uploadedRevision: number };

// 앱의 컬럼 이름은 docs/sync.md 의 필드 이름과 같다. 시각의 표현과 소수 자리만 바꾼다.
export const TIME_FIELDS = new Set(['startedAt', 'endedAt', 'completedAt', 'eatenAt', 'measuredAt']);
const ONE_DECIMAL = new Set(['speedLevel', 'incline', 'resistance', 'proteinG', 'carbsG', 'fatG', 'heightCm']);

function toWire(field: string, value: unknown): unknown {
  if (typeof value !== 'number') return value;
  if (TIME_FIELDS.has(field)) return new Date(value).toISOString();
  const scale = ONE_DECIMAL.has(field) ? 10 : 100;
  return Math.round(value * scale) / scale;
}

export function toRecord(type: SyncType, row: SyncRow): SyncRecord {
  const { id, revision, deleted, uploadedRevision: _, ...fields } = row;
  const data = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, toWire(k, v)]));
  return { type, id, revision, deleted, data } as unknown as SyncRecord;
}

/** 서버의 기록을 앱의 한 줄로 바꾼다. 앱이 모르는 필드는 버린다. */
export function fromRecord(table: SyncTable, { id, revision, deleted, data }: SyncRecord): SyncRow {
  const row: SyncRow = { id, revision, deleted, uploadedRevision: revision };
  const values = data as Record<string, unknown>;
  for (const field of Object.keys(getTableColumns(table))) {
    if (field in row) continue;
    const value = values[field] ?? null;
    row[field] = TIME_FIELDS.has(field) && typeof value === 'string' ? Date.parse(value) : value;
  }
  return row;
}

export const SYNC_TYPE_LABELS: Record<SyncType, string> = {
  workout_exercise: '종목',
  workout_routine: '루틴',
  workout_routine_exercise: '루틴의 종목',
  workout_session: '운동',
  workout_session_exercise: '운동한 종목',
  workout_set: '세트',
  workout_cardio: '유산소',
  nutrition_meal: '끼니',
  nutrition_meal_item: '음식',
  nutrition_saved_food: '자주 먹는 메뉴',
  body_weight: '체중',
  body_goal: '목표',
};
