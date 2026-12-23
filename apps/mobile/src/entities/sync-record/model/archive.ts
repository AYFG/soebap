import { getTableColumns, type Column } from 'drizzle-orm';

import type { SyncRecord } from '@/shared/api';
import { SYNC_TABLES } from '@/shared/db';

import { TIME_FIELDS, type SyncType } from './convert';
import { LIMITS } from './limits';

const FORMAT = 'soebap-records';
/** 필드나 종류를 바꾸면 올린다. 이전 번호의 파일은 계속 읽는다. */
const VERSION = 1;

export type Archive = { exportedAt: string; records: SyncRecord[] };

/** INVALID: 쇠밥의 기록 파일이 아니거나 망가짐, NEWER: 더 새로운 앱이 만듦 */
export class ArchiveError extends Error {
  constructor(readonly reason: 'INVALID' | 'NEWER', detail: string) {
    super(detail);
  }
}

export const writeArchive = (records: readonly SyncRecord[], now: number): string =>
  JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: new Date(now).toISOString(), records });

/** 파일을 읽고 값을 하나하나 확인한다. 저장하기 전에 확인하므로 망가진 파일은 아무것도 바꾸지 않는다. */
export function readArchive(text: string): Archive {
  let file: Partial<Archive & { format: string; version: number }> | null;
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, '')) as typeof file;
  } catch {
    throw new ArchiveError('INVALID', 'JSON 이 아닙니다');
  }
  if (file?.format !== FORMAT || typeof file.version !== 'number') throw new ArchiveError('INVALID', '쇠밥의 파일이 아닙니다');
  if (file.version > VERSION) throw new ArchiveError('NEWER', `형식 ${file.version}`);
  if (typeof file.exportedAt !== 'string' || Number.isNaN(Date.parse(file.exportedAt)) || !Array.isArray(file.records)) {
    throw new ArchiveError('INVALID', '기록이 없습니다');
  }
  const order = new Map<string, number>(SYNC_TABLES.map(({ type }, i) => [type, i]));
  for (const r of file.records) checkRecord(r);
  if (new Set(file.records.map((r) => r.id)).size !== file.records.length) throw new ArchiveError('INVALID', '번호가 겹칩니다');
  return { exportedAt: file.exportedAt, records: [...file.records].sort((a, b) => order.get(a.type)! - order.get(b.type)!) };
}

const SYNC_KEYS = new Set(['id', 'revision', 'deleted', 'uploadedRevision']);
const isCount = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 1;

function checkRecord(r: SyncRecord | null): void {
  const table = SYNC_TABLES.find((t) => t.type === r?.type)?.table;
  if (!r || typeof r.type !== 'string') throw new ArchiveError('INVALID', '기록의 종류가 없습니다');
  if (!table) throw new ArchiveError('NEWER', `모르는 종류 ${r.type}`);
  const { id, revision, deleted, data } = r as { id: unknown; revision: unknown; deleted: unknown; data: unknown };
  if (typeof id !== 'string' || !UUID.test(id) || !isCount(revision) || typeof deleted !== 'boolean' || typeof data !== 'object' || !data) {
    throw new ArchiveError('INVALID', `${r.type} 의 번호`);
  }
  const columns = getTableColumns(table) as Record<string, Column>;
  const values = data as Record<string, unknown>;
  for (const field of Object.keys(values)) if (!(field in columns)) throw new ArchiveError('NEWER', `모르는 값 ${r.type}.${field}`);
  for (const [field, column] of Object.entries(columns)) {
    if (!SYNC_KEYS.has(field) && !isValid(r.type, field, column, values[field] ?? null)) throw new ArchiveError('INVALID', `${r.type}.${field}`);
  }
  if ((values.minReps as number) > (values.maxReps as number)) throw new ArchiveError('INVALID', `${r.type}.minReps`);
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** 1900년부터 9999년까지만 서버가 받는다. */
const isYear = (ms: number) => ms >= Date.UTC(1900, 0, 1) && ms < Date.UTC(10_000, 0, 1);

/** 2월 31일처럼 없는 날은 다른 날로 읽히므로 다시 적어 견준다. */
function isDate(value: string): boolean {
  const ms = DATE.test(value) ? Date.parse(value) : NaN;
  return isYear(ms) && new Date(ms).toISOString().startsWith(value);
}

function isValid(type: SyncType, field: string, column: Column, value: unknown): boolean {
  if (value === null) return !column.notNull;
  if (TIME_FIELDS.has(field)) return typeof value === 'string' && TIME.test(value) && isDate(value.slice(0, 10)) && isYear(Date.parse(value));
  if (field === 'date' || field === 'startDate') return typeof value === 'string' && isDate(value);
  if (column.enumValues) return column.enumValues.includes(value as string);
  if (typeof value !== column.dataType) return false;
  const [min, max] = LIMITS[type][field] ?? [-Infinity, Infinity];
  if (typeof value === 'number') return value >= min && value <= max && (column.getSQLType() !== 'integer' || Number.isInteger(value));
  if (typeof value !== 'string') return true;
  if (field.endsWith('Id')) return UUID.test(value);
  return value.length <= max && (min === 0 || value.trim() !== '');
}
