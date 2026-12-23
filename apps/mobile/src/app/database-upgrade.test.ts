import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { getTableName, sql } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { beforeAll, expect, test } from 'vitest';

import { getBodyWeight } from '@/entities/body-weight';
import { listCardio } from '@/entities/cardio';
import { getGoal } from '@/entities/goal';
import { listDayMeals, listSavedFoods } from '@/entities/meal';
import { listPendingPhotos, listSavedPhotos, photoFoods } from '@/entities/meal-photo';
import { getNextRoutineId, listRoutines } from '@/entities/routine';
import { applySnapshot, listPending, listRejections, readRecords } from '@/entities/sync-record';
import { getWorkout, listPastSessions } from '@/entities/workout';
import { completeGoal, draftFrom, suggest } from '@/features/set-goal/model/goal-draft';
import type { SyncRecord } from '@/shared/api';
import { db, migrateDatabase, schema } from '@/shared/db';

// 휴대폰에 설치된 버전의 DB 구조와 기록. 구조를 바꿀 때마다 여기에서 업데이트해도 기록이 남아야 한다.
const baseline = readFileSync('test/baseline/2a4a539.sql', 'utf8');
type Row = Record<string, unknown>;

const old = new DatabaseSync(':memory:');
old.exec(baseline);
const oldTables = (old.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_\\_%' ESCAPE '\\'").all() as { name: string }[]).map((t) => t.name);
const tables = Object.values(schema).filter((t) => t instanceof SQLiteTable);
const DAY = '2030-01-02';

beforeAll(async () => {
  for (const statement of baseline.split(/;\n/)) if (statement.trim()) db.run(sql.raw(statement));
  await migrateDatabase();
});

test('기준 자료에는 모든 표에 기록이 있다', () => {
  expect(oldTables.length).toBeGreaterThan(15);
  for (const name of oldTables) expect([name, old.prepare(`SELECT 1 FROM ${name}`).all().length > 0]).toEqual([name, true]);
});

test('업데이트해도 이전 기록의 줄과 값이 그대로다', () => {
  for (const name of oldTables) {
    const before = old.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all().map((r) => ({ ...r }) as Row);
    const columns = Object.keys(before[0]!);
    const after = db.all<Row>(sql.raw(`SELECT ${columns.join(', ')} FROM ${name} ORDER BY rowid`)).map((r) => ({ ...r }));
    expect({ [name]: after }).toEqual({ [name]: before });
  }
  expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
  // 업데이트하는 동안에만 끈다.
  expect(db.get(sql`PRAGMA foreign_keys`)).toEqual({ foreign_keys: 1 });
});

test('업데이트한 DB 의 칸이 앱의 스키마와 같다', () => {
  for (const table of tables) {
    const actual = db.all<{ name: string; notnull: number }>(sql.raw(`PRAGMA table_info(${getTableName(table)})`)).map((c) => `${c.name} ${c.notnull}`);
    // 기본 키는 SQLite 가 NOT NULL 로 적지 않을 수도 있어 이름만 본다.
    const strip = (c: string, primary: boolean) => (primary ? c.split(' ')[0]! : c);
    const { columns } = getTableConfig(table);
    const primary = new Set(columns.filter((c) => c.primary).map((c) => c.name));
    expect({ [getTableName(table)]: actual.map((c) => strip(c, primary.has(c.split(' ')[0]!))).sort() }).toEqual({
      [getTableName(table)]: columns.map((c) => strip(`${c.name} ${Number(c.notNull)}`, c.primary)).sort(),
    });
  }
});

test('업데이트한 DB 의 칸, 색인, 가리키는 표가 새로 설치한 것과 같다', () => {
  const fresh = new DatabaseSync(':memory:');
  const dir = 'src/shared/db/migrations';
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) fresh.exec(readFileSync(`${dir}/${file}`, 'utf8'));
  const describe = (all: (query: string) => object[]) => {
    const rows = (query: string) => all(query).map((r) => JSON.stringify(r)).sort();
    const indexes = "SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL";
    return {
      indexes: rows(indexes),
      ...Object.fromEntries(
        tables.map(getTableName).map((name) => [name, [...rows(`PRAGMA foreign_key_list(${name})`), ...rows(`SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('${name}')`)]]),
      ),
    };
  };
  const expected = describe((q) => fresh.prepare(q).all());
  expect(expected.indexes.length).toBeGreaterThan(5);
  expect(describe((q) => db.all<object>(sql.raw(q)))).toEqual(expected);
});

test('업데이트한 뒤 앱이 이전 기록을 읽고 올린다', () => {
  expect(listRoutines().map((r) => [r.name, r.exercises.length])).toEqual([['가슴', 1]]);
  const [session] = listPastSessions(DAY, DAY);
  expect(getWorkout(session!.id)?.exercises[0]?.sets[0]).toMatchObject({ weightKg: 60, reps: 10, rpe: 8 });
  expect(listCardio(DAY, DAY)).toHaveLength(1);
  expect(getBodyWeight(DAY)?.weightKg).toBe(72.4);
  expect(getGoal(DAY)).toMatchObject({ kcal: 2000, proteinG: 130, targetWeightKg: 70 });

  const lunch = listDayMeals(DAY).find((m) => m.slot === 'LUNCH')!;
  expect(lunch.items.map((i) => [i.name, i.amount, i.kcal, i.proteinG, i.carbsG, i.fatG, i.source])).toEqual([
    ['현미밥', '1공기', 300, 6.5, null, null, 'AI'],
    ['두부', '약 150g', null, null, null, null, 'MANUAL'],
  ]);
  expect(listSavedFoods()).toMatchObject([{ name: '김밥', kcal: 480, carbsG: null, fatG: null }]);

  // 이전 버전에서 분석했거나 고치던 사진도 확인할 수 있다.
  expect(listSavedPhotos(DAY)).toHaveLength(1);
  expect(listPendingPhotos().map((p) => photoFoods(p).map((f) => [f.name, f.carbsG, f.fatG]))).toEqual([[['현미밥', null, null]], [['김치', null, null]]]);

  expect(listRejections()).toHaveLength(1);
  const pending = listPending({ skipRejected: false });
  expect(readRecords(pending)).toHaveLength(pending.length);
  expect(pending.length).toBeGreaterThan(0);
});

test('업데이트한 DB 에 루틴 없는 운동과 칼로리만 있는 목표를 가져온다', () => {
  const record = (type: string, id: string, data: object) => ({ type, id, revision: 1, deleted: false, data }) as unknown as SyncRecord;
  const blank = { proteinG: null, targetWeightKg: null, weeklyLossKg: null, sex: null, heightCm: null, birthYear: null, activity: null };
  applySnapshot([
    record('workout_session', 'free', { routineId: null, startedAt: '2030-02-01T01:00:00Z', endedAt: '2030-02-01T02:00:00Z', autoEnded: false, date: '2030-02-01' }),
    record('body_weight', 'weight', { measuredAt: null, weightKg: 71, date: '2030-02-01' }),
    record('body_goal', 'kcal-only', { ...blank, startDate: '2030-02-01', kcal: 2300 }),
    record('body_goal', 'gain', { ...blank, startDate: '2030-02-02', kcal: 2800, targetWeightKg: 75, weeklyLossKg: -0.25 }),
  ]);

  expect(getWorkout('free')?.session.routineId).toBeNull();
  expect(getNextRoutineId()).toBe(listRoutines()[0]!.id);
  expect(getBodyWeight('2030-02-01')?.weightKg).toBe(71);
  expect(getGoal('2030-02-01')).toMatchObject({ kcal: 2300, ...blank });
  expect(getGoal('2030-02-02')).toMatchObject({ kcal: 2800, weeklyLossKg: -0.25 });
  // 칼로리만 있는 목표를 열어도 정한 칼로리가 남고, 몸 정보를 채우기 전에는 저장하지 않는다.
  const draft = draftFrom(getGoal('2030-02-01'), 71, 2030);
  expect(draft.kcal).toBe(2300);
  expect(completeGoal(draft, suggest(draft, 71, 2030))).toBeNull();
});
