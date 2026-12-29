import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { listExercises, listHiddenExercises } from '@/entities/exercise';
import { listBodyWeights } from '@/entities/body-weight';
import { forgetConnection, getConnection, saveConnection, setImportStep } from '@/entities/server-connection';
import { listPending, listRejections, mergeRecords, readAllRecords } from '@/entities/sync-record';
import { saveBodyWeight } from '@/features/log-body-weight/model/log-body-weight';
import { pairServer } from '@/features/pair-server';
import { restoreFromServer, skipRestore } from '@/features/restore-data';
import { upload, useUploadState } from '@/features/upload-changes';
import type { SyncRecord } from '@/shared/api';
import { db, insertRow, migrateDatabase, schema, SYNC_TABLES, updateRow } from '@/shared/db';

const URL = 'https://soebap.example';
const LINK = { url: URL, code: '7K3M9QX2TB' };

/** docs/sync.md 의 규칙만 흉내 낸 서버 */
const server = {
  records: new Map<string, SyncRecord>(),
  token: '',
  reject: new Set<string>(),
  sent: [] as SyncRecord[][],
  down: false,
  /** 응답하기 직전에 휴대폰에서 일어나는 일 */
  during: null as null | (() => void),
  /** 요청 전체를 거절하게 하는 기록과 그 답 */
  poison: new Map<string, number>(),
  /** 요청 전체를 거절하기 직전에 휴대폰에서 일어나는 일 */
  onPoison: null as null | ((sent: number) => void),
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function answer(input: string, init: RequestInit): Promise<Response> {
  if (server.down) throw new TypeError('Network request failed');
  const { pathname, searchParams } = new globalThis.URL(input);
  const body = init.body ? JSON.parse(init.body as string) : null;
  if (pathname.endsWith('/devices/pair')) {
    if (body.code !== LINK.code) return json({ code: 'PAIRING_CODE_INVALID' }, 400);
    server.token = `token-${Math.random()}`;
    return json({ deviceId: 'x', deviceToken: server.token });
  }
  if ((init.headers as Record<string, string>).Authorization !== `Bearer ${server.token}`) return json({ code: 'UNAUTHORIZED' }, 401);
  if (pathname.endsWith('/sync/snapshot')) {
    const limit = Number(searchParams.get('limit') ?? 2);
    const from = Number(searchParams.get('cursor') ?? 0);
    const all = SYNC_TABLES.flatMap(({ type }) => [...server.records.values()].filter((r) => r.type === type));
    return json({ items: all.slice(from, from + limit), nextCursor: from + limit < all.length ? String(from + limit) : null });
  }
  const changes = body.changes as SyncRecord[];
  server.sent.push(changes);
  const poison = changes.map((c) => server.poison.get(c.id)).find(Boolean);
  if (poison) server.onPoison?.(changes.length);
  if (poison) return json({ code: { 400: 'INVALID_REQUEST', 413: 'REQUEST_TOO_LARGE' }[poison] }, poison);
  const [applied, rejected]: [unknown[], unknown[]] = [[], []];
  for (const change of changes) {
    const { type, id, revision } = change;
    if (server.reject.has(id)) {
      rejected.push({ type, id, revision, code: 'INVALID_DATA', message: '값이 이상합니다' });
      continue;
    }
    if ((server.records.get(id)?.revision ?? 0) < revision) server.records.set(id, change);
    applied.push({ type, id, revision });
  }
  server.during?.();
  return json({ applied, rejected });
}

const wipe = () => {
  db.delete(schema.localSyncRejection).run();
  db.delete(schema.localSetting).run();
  for (const { table } of [...SYNC_TABLES].reverse()) db.delete(table).run();
};
const rows = () => SYNC_TABLES.map(({ table }) => db.select().from(table).orderBy(table.id).all());
const error = () => (useUploadState.getState().error as { code?: string } | null)?.code ?? null;

const exercise = (name: string) =>
  insertRow(schema.workoutExercise, { name, bodyPart: 'CHEST', equipment: 'BARBELL', barWeightKg: 20, restSeconds: 120, incrementKg: 2.5 });

/** 세트까지 딸린 운동 하나 */
function workout() {
  const exerciseId = exercise('벤치프레스');
  const routineId = insertRow(schema.workoutRoutine, { name: '가슴', position: 0 });
  const plan = { exerciseId, position: 0, targetSets: 3, minReps: 8, maxReps: 12 };
  insertRow(schema.workoutRoutineExercise, { routineId, ...plan });
  const sessionId = insertRow(schema.workoutSession, { routineId, date: '2030-01-10', startedAt: 1_893_456_000_123, endedAt: null, autoEnded: false });
  const sessionExerciseId = insertRow(schema.workoutSessionExercise, { sessionId, ...plan, status: 'ACTIVE' });
  const setId = insertRow(schema.workoutSet, {
    sessionExerciseId, setNumber: 1, weightKg: 60.00000001, reps: 10, isWarmup: false, rpe: 8, completedAt: 1_893_456_060_000,
  });
  return { exerciseId, sessionId, setId };
}

beforeAll(async () => {
  await migrateDatabase();
  vi.stubGlobal('fetch', answer);
});
beforeEach(async () => {
  wipe();
  await forgetConnection();
  Object.assign(server, { records: new Map(), token: '', reject: new Set(), sent: [], down: false, during: null, poison: new Map(), onPoison: null });
});

test('연결하면 상위 데이터부터 정해진 형식으로 올린다', async () => {
  const { setId } = workout();
  await pairServer(LINK, '내 휴대폰');
  await upload({ retryRejected: true });
  const [sent] = server.sent;
  expect(sent!.map((r) => r.type)).toEqual([
    'workout_exercise', 'workout_routine', 'workout_routine_exercise', 'workout_session', 'workout_session_exercise', 'workout_set',
  ]);
  expect(sent![3]!.data).toMatchObject({ date: '2030-01-10', startedAt: '2030-01-01T00:00:00.123Z', endedAt: null });
  const set = server.records.get(setId)!;
  expect(set.data).toMatchObject({ weightKg: 60, reps: 10, rpe: 8 });
  for (const key of ['id', 'revision', 'deleted', 'uploadedRevision']) expect(set.data).not.toHaveProperty(key);
  expect(listPending({ skipRejected: false })).toEqual([]);
  expect(getConnection()).toMatchObject({ importStep: null, revoked: false, lastUploadedAt: expect.any(Number) });
  // 바뀐 것이 없으면 부르지 않는다
  await upload({ retryRejected: true });
  expect(server.sent).toHaveLength(1);
});

test('올리는 사이에 고친 기록은 다시 올린다', async () => {
  saveBodyWeight('2030-01-10', 72, null);
  await pairServer(LINK, '내 휴대폰');
  server.during = () => {
    server.during = null;
    saveBodyWeight('2030-01-10', 71.5, null);
  };
  await upload({ retryRejected: true });
  expect(listPending({ skipRejected: false })).toHaveLength(1);
  await upload({ retryRejected: false });
  expect([...server.records.values()].map((r) => [r.revision, (r.data as { weightKg: number }).weightKg])).toEqual([[2, 71.5]]);
});

test('거절된 기록은 표시하고, 고치거나 다시 시도할 때만 보낸다', async () => {
  const { setId } = workout();
  server.reject.add(setId);
  await pairServer(LINK, '내 휴대폰');
  await upload({ retryRejected: true });
  expect(listRejections()).toMatchObject([{ id: setId, type: 'workout_set', revision: 1, message: '값이 이상합니다' }]);
  await upload({ retryRejected: false });
  expect(server.sent).toHaveLength(1);
  await upload({ retryRejected: true });
  expect(server.sent).toHaveLength(2);
  server.reject.clear();
  updateRow(schema.workoutSet, setId, { reps: 9 });
  await upload({ retryRejected: false });
  expect([listRejections(), listPending({ skipRejected: false })]).toEqual([[], []]);
});

test('100개씩 나누고, 서버가 꺼지면 남겨 두었다가 이어서 올린다', async () => {
  for (let i = 0; i < 201; i++) exercise(`종목 ${i}`);
  await pairServer(LINK, '내 휴대폰');
  server.during = () => void (server.down = true);
  await upload({ retryRejected: true });
  expect([error(), listPending({ skipRejected: false }).length]).toEqual(['NETWORK', 101]);
  Object.assign(server, { down: false, during: null });
  await upload({ retryRejected: true });
  expect([error(), server.sent.map((s) => s.length)]).toEqual([null, [100, 100, 1]]);
});

test('다른 휴대폰을 연결하면 멈추고, 다시 연결하면 전부 다시 올린다', async () => {
  saveBodyWeight('2030-01-10', 72, null);
  await pairServer(LINK, '내 휴대폰');
  await upload({ retryRejected: true });
  server.token = 'other-phone';
  saveBodyWeight('2030-01-11', 71, null);
  await upload({ retryRejected: false });
  expect(getConnection()?.revoked).toBe(true);
  await pairServer(LINK, '내 휴대폰');
  expect(getConnection()?.revoked).toBe(false);
  expect(listPending({ skipRejected: false })).toHaveLength(2);
});

test('이전 연결의 실패는 그 사이 새로 한 연결을 끊지 않는다', async () => {
  saveConnection({ url: URL, token: 'old' });
  server.token = 'new';
  const running = upload({ retryRejected: true });
  saveConnection({ url: URL, token: 'new' });
  await running;
  expect([getConnection()?.revoked, error()]).toEqual([false, null]);
});

test('틀린 코드로는 연결하지 않는다', async () => {
  await expect(pairServer({ url: URL, code: 'WRONG' }, '내 휴대폰')).rejects.toMatchObject({ code: 'PAIRING_CODE_INVALID' });
  expect(getConnection()).toBeNull();
});

test('D7 새 휴대폰은 고를 때까지 올리지 않고, 가져오면 이전 기록과 같아진다', async () => {
  workout();
  saveBodyWeight('2030-01-09', 73, 1_893_456_000_000);
  await pairServer(LINK, '이전 휴대폰');
  await upload({ retryRejected: true });
  updateRow(schema.workoutSet, db.select().from(schema.workoutSet).get()!.id, { weightKg: 60 });
  await upload({ retryRejected: true });
  const before = rows();

  wipe();
  const [duplicate, own] = [exercise('벤치프레스'), exercise('딥스')];
  await pairServer(LINK, '새 휴대폰');
  await upload({ retryRejected: true });
  expect(getConnection()?.importStep).toBe('ASK');
  const sent = server.sent.length;
  await upload({ retryRejected: true });
  expect(server.sent).toHaveLength(sent);

  expect(await restoreFromServer(() => {})).toBe(server.records.size);
  const ids = db.select().from(schema.workoutExercise).all().map((e) => e.id);
  expect([ids.includes(duplicate), ids.includes(own)]).toEqual([false, true]);
  db.delete(schema.workoutExercise).where(eq(schema.workoutExercise.id, own)).run();
  expect(rows()).toEqual(before);
});

test('부위를 고치거나 숨긴 기본 종목은 새 휴대폰의 기본 종목과 겹치지 않는다', async () => {
  const [moved, hidden] = [exercise('벤치프레스'), exercise('딥스')];
  updateRow(schema.workoutExercise, moved, { bodyPart: 'SHOULDERS' });
  updateRow(schema.workoutExercise, hidden, { deleted: true });
  await pairServer(LINK, '이전 휴대폰');
  await upload({ retryRejected: true });
  const before = rows();
  wipe();
  exercise('벤치프레스');
  exercise('딥스');
  await pairServer(LINK, '새 휴대폰');
  await restoreFromServer(() => {});
  expect(rows()).toEqual(before);
});

test('가져올 때 휴대폰의 것이 더 새로우면 남기고 올린다', async () => {
  saveBodyWeight('2030-01-10', 72, null);
  await pairServer(LINK, '내 휴대폰');
  await upload({ retryRejected: true });
  saveBodyWeight('2030-01-10', 70, null);
  await restoreFromServer(() => {});
  expect(listBodyWeights('2030-01-01', '2030-01-31')).toMatchObject([{ weightKg: 70 }]);
  expect(listPending({ skipRejected: false })).toHaveLength(1);
});

test('가져오다 끊기거나 모르는 기록이 있으면 아무것도 바꾸지 않는다', async () => {
  workout();
  await pairServer(LINK, '이전 휴대폰');
  await upload({ retryRejected: true });
  wipe();
  await pairServer(LINK, '새 휴대폰');
  await expect(restoreFromServer(() => void (server.down = true))).rejects.toMatchObject({ code: 'NETWORK' });
  expect(rows().flat()).toEqual([]);
  server.down = false;
  server.records.set('z', { type: 'workout_exercise', id: 'z', revision: 1, deleted: false, data: {} } as unknown as SyncRecord);
  await expect(restoreFromServer(() => {})).rejects.toThrow();
  expect(rows().flat()).toEqual([]);
  expect(getConnection()?.importStep).toBe('CHECK');
});

test('가져오지 않기를 고르면 휴대폰의 기록만 올린다', async () => {
  workout();
  await pairServer(LINK, '이전 휴대폰');
  await upload({ retryRejected: true });
  wipe();
  saveBodyWeight('2030-02-01', 69, null);
  await pairServer(LINK, '새 휴대폰');
  await upload({ retryRejected: true });
  await skipRestore(() => {});
  await upload({ retryRejected: true });
  expect(server.sent.at(-1)!.map((r) => r.type)).toEqual(['body_weight']);
  expect(rows().flat()).toHaveLength(1);
});

const uploaded = () => [...server.records.values()];
const kgOnServer = () => uploaded().filter((r) => r.type === 'body_weight').map((r) => [r.revision, (r.data as { weightKg: number }).weightKg]);

test('백업에서 돌아와 revision 이 서버와 같거나 작아도 내용이 다르면 휴대폰의 값을 올린다', async () => {
  for (const restore of [restoreFromServer, skipRestore]) {
    wipe();
    await forgetConnection();
    server.records.clear();
    saveBodyWeight('2030-01-10', 72, null);
    const backup = db.select().from(schema.bodyWeight).get()!;
    await pairServer(LINK, '이전 휴대폰');
    await upload({ retryRejected: true });
    saveBodyWeight('2030-01-10', 71, null);
    if (restore === skipRestore) saveBodyWeight('2030-01-10', 70, null);
    await upload({ retryRejected: true });

    wipe();
    db.insert(schema.bodyWeight).values(backup).run();
    saveBodyWeight('2030-01-10', 75, null);
    await pairServer(LINK, '새 휴대폰');
    await upload({ retryRejected: true });
    await restore(() => {});
    const revision = restore === skipRestore ? 4 : 3;
    expect(listBodyWeights('2030-01-01', '2030-01-31')).toMatchObject([{ weightKg: 75, revision }]);
    await upload({ retryRejected: true });
    expect(kgOnServer()).toEqual([[revision, 75]]);
    expect(listPending({ skipRejected: false })).toEqual([]);
  }
});

test('가져오지 않기를 고르면 고치지 않은 기록은 서버의 revision 을 이어받아, 다음에 고친 값이 올라간다', async () => {
  saveBodyWeight('2030-01-10', 72, null);
  const backup = db.select().from(schema.bodyWeight).get()!;
  await pairServer(LINK, '이전 휴대폰');
  await upload({ retryRejected: true });
  for (const kg of [71, 72]) saveBodyWeight('2030-01-10', kg, null);
  await upload({ retryRejected: true });
  wipe();
  db.insert(schema.bodyWeight).values(backup).run();
  await pairServer(LINK, '새 휴대폰');
  await upload({ retryRejected: true });
  await skipRestore(() => {});
  expect(listPending({ skipRejected: false })).toEqual([]);
  saveBodyWeight('2030-01-10', 69, null);
  await upload({ retryRejected: true });
  expect(kgOnServer()).toEqual([[4, 69]]);
});

test('가져오지 않기를 고르고 서버를 확인하지 못하면 고르기 전 그대로다', async () => {
  saveBodyWeight('2030-01-10', 72, null);
  await pairServer(LINK, '이전 휴대폰');
  await upload({ retryRejected: true });
  await pairServer(LINK, '새 휴대폰');
  await upload({ retryRejected: true });
  server.down = true;
  await expect(skipRestore(() => {})).rejects.toMatchObject({ code: 'NETWORK' });
  expect(getConnection()?.importStep).toBe('ASK');
});

test('기본 종목을 이미 올린 뒤 파일을 가져와도 다음 휴대폰에서 두 벌이 되지 않는다', async () => {
  exercise('벤치프레스');
  exercise('딥스');
  const file = readAllRecords();
  wipe();
  exercise('벤치프레스');
  exercise('딥스');
  await pairServer(LINK, '내 휴대폰');
  await upload({ retryRejected: true });
  mergeRecords(file, { connected: true });
  expect([listExercises().map((e) => e.id), listHiddenExercises()]).toEqual([file.map((r) => r.id), []]);
  await upload({ retryRejected: true });
  expect([uploaded().length, uploaded().filter((r) => !r.deleted).map((r) => r.id).sort()]).toEqual([4, file.map((r) => r.id).sort()]);

  wipe();
  exercise('벤치프레스');
  exercise('딥스');
  await pairServer(LINK, '다음 휴대폰');
  await restoreFromServer(() => {});
  expect([listExercises().map((e) => e.id), listHiddenExercises()]).toEqual([file.map((r) => r.id), []]);
  expect(listPending({ skipRejected: false })).toEqual([]);
});

test('묶음 전체가 거절되면 반씩 나눠 보내고, 원인인 기록만 거절로 적고 나머지를 올린다', async () => {
  const ids = Array.from({ length: 10 }, (_, i) => exercise(`종목 ${i}`));
  const [big, odd] = [ids[3]!, ids[7]!];
  server.poison = new Map([[big, 413], [odd, 400]]);
  await pairServer(LINK, '내 휴대폰');
  await upload({ retryRejected: true });
  expect(error()).toBeNull();
  expect(uploaded().map((r) => r.id)).toEqual(ids.filter((id) => id !== big && id !== odd));
  expect(listRejections().map((r) => [r.id, r.code])).toEqual([[big, 'REQUEST_TOO_LARGE'], [odd, 'INVALID_REQUEST']]);
  expect(listPending({ skipRejected: true })).toEqual([]);
  // 고치기 전에는 다시 보내지 않고, 고치면 올라간다.
  const sent = server.sent.length;
  await upload({ retryRejected: false });
  expect(server.sent).toHaveLength(sent);
  server.poison.clear();
  updateRow(schema.workoutExercise, big, { name: '짧은 이름' });
  await upload({ retryRejected: false });
  expect(listRejections().map((r) => r.id)).toEqual([odd]);
});

test('나눠 보내는 사이에 서버가 꺼지면 거절로 적지 않고 남겨 둔다', async () => {
  const ids = Array.from({ length: 4 }, (_, i) => exercise(`종목 ${i}`));
  server.poison.set(ids[3]!, 413);
  server.during = () => void (server.down = true);
  await pairServer(LINK, '내 휴대폰');
  await upload({ retryRejected: true });
  expect([error(), listRejections(), listPending({ skipRejected: false }).map((p) => p.id)]).toEqual(['NETWORK', [], ids.slice(2)]);
});

test('나눠 보내는 사이에 다른 서버로 바꾸면 나머지를 보내지 않고 거절도 적지 않는다', async () => {
  const ids = Array.from({ length: 4 }, (_, i) => exercise(`종목 ${i}`));
  const change = () => saveConnection({ url: URL, token: 'other' });
  const sizes = () => server.sent.map((s) => s.length);
  server.poison.set(ids[3]!, 413);

  // 앞쪽 절반을 보낸 직후
  await pairServer(LINK, '내 휴대폰');
  server.during = change;
  await upload({ retryRejected: true });
  expect([sizes(), listRejections()]).toEqual([[4, 2], []]);

  // 하나 남은 기록이 거절되기 직전
  Object.assign(server, { sent: [], during: null, onPoison: (n: number) => n === 1 && change() });
  await pairServer(LINK, '내 휴대폰');
  setImportStep(null);
  await upload({ retryRejected: true });
  expect([sizes().at(-1), listRejections()]).toEqual([1, []]);

  // 묶음이 거절된 직후
  Object.assign(server, { sent: [], onPoison: change });
  await pairServer(LINK, '내 휴대폰');
  setImportStep(null);
  await upload({ retryRejected: true });
  expect([sizes(), listRejections()]).toEqual([[4], []]);
});
