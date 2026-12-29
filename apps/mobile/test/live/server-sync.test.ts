import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { listExercises, seedExercises } from '@/entities/exercise';
import { forgetConnection, getConnection } from '@/entities/server-connection';
import { listPending, listRejections } from '@/entities/sync-record';
import { eraseServerRecords, wipePhone } from '@/features/erase-data';
import { saveBodyWeight } from '@/features/log-body-weight/model/log-body-weight';
import { pairServer } from '@/features/pair-server';
import { restoreFromServer, skipRestore } from '@/features/restore-data';
import { upload, useUploadState } from '@/features/upload-changes';
import { readSnapshot, uploadChanges, type SyncRecord } from '@/shared/api';
import { db, insertRow, migrateDatabase, schema, SYNC_TABLES, updateRow } from '@/shared/db';

vi.mock('@/shared/photos', () => ({ removeUnusedPhotos() {}, removeTemporaryPhotos() {} }));
vi.mock('@/shared/files', () => ({ removeTemporaryExports() {} }));

// test/live/run.mjs 가 띄운 서버. 가짜 서버로 하는 src/app/server-sync.test.ts 와 달리 서버의 검사와 저장까지 거친다.
const url = process.env.LIVE_URL!;

/** 브라우저로 로그인해 등록 코드를 만드는 것을 대신한다. */
async function pairingCode(): Promise<string> {
  const jar = new Map<string, string>();
  const visit = async (path: string, form?: Record<string, string>) => {
    const response = await fetch(url + path, {
      method: form ? 'POST' : 'GET',
      redirect: 'manual',
      headers: { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') },
      body: form ? new URLSearchParams(form) : undefined,
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = cookie.match(/^([^=]+)=([^;]*)/)!;
      jar.set(name!, value!);
    }
    return response.text();
  };
  const csrf = (html: string) => html.match(/name="_csrf"[^>]*value="([^"]+)"/)![1]!;
  await visit('/login', { username: 'me', password: process.env.LIVE_PASSWORD!, _csrf: csrf(await visit('/login')) });
  const html = await visit('/connect/pairing-code', { _csrf: csrf(await visit('/connect')) });
  return html.match(/등록 코드<\/dt>\s*<dd>([^<]+)</)![1]!;
}

const pair = async (name: string) => pairServer({ url, code: await pairingCode() }, name);
const sync = () => upload({ retryRejected: true });
const error = () => (useUploadState.getState().error as { code?: string } | null)?.code ?? null;
const pending = () => listPending({ skipRejected: false });
const rows = () => SYNC_TABLES.map(({ table }) => db.select().from(table).orderBy(table.id).all());

async function serverRecords(): Promise<SyncRecord[]> {
  const items: SyncRecord[] = [];
  for (let cursor: string | undefined, first = true; first || cursor; first = false) {
    const page = await readSnapshot(getConnection()!.server, { cursor, limit: 100 });
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  }
  return items;
}

const exercise = (name: string) =>
  insertRow(schema.workoutExercise, { name, bodyPart: 'BACK', equipment: 'BODYWEIGHT', barWeightKg: null, restSeconds: 120, incrementKg: 2.5 });

/** 동기화하는 표마다 한 줄 이상. 비울 수 있는 칸은 채운 줄과 비운 줄을 함께 둔다. */
function everything() {
  const exerciseId = exercise('풀업 🏋️');
  const routineId = insertRow(schema.workoutRoutine, { name: '등', position: 0 });
  const plan = { exerciseId, position: 0, targetSets: 3, minReps: 8, maxReps: 12 };
  insertRow(schema.workoutRoutineExercise, { routineId, ...plan });
  const sessionId = insertRow(schema.workoutSession, { routineId, date: '2026-01-10', startedAt: 1_768_039_200_123, endedAt: 1_768_042_800_456, autoEnded: true });
  insertRow(schema.workoutSession, { routineId: null, date: '2026-01-11', startedAt: null, endedAt: null, autoEnded: false });
  const sessionExerciseId = insertRow(schema.workoutSessionExercise, { sessionId, ...plan, status: 'SWAPPED' });
  const set = { sessionExerciseId, reps: 10, isWarmup: false };
  const setId = insertRow(schema.workoutSet, { ...set, setNumber: 1, weightKg: -12.25, rpe: 8, completedAt: 1_768_039_260_789 });
  insertRow(schema.workoutSet, { ...set, setNumber: 2, weightKg: 0, isWarmup: true, rpe: null, completedAt: null });
  insertRow(schema.workoutCardio, { kind: 'TREADMILL', date: '2026-01-10', durationSeconds: 1800, distanceMeters: 5000, speedLevel: null, incline: 1.5, resistance: null, sessionId });
  insertRow(schema.workoutCardio, { kind: 'STAIR_CLIMBER', date: '2026-01-11', durationSeconds: 600, distanceMeters: null, speedLevel: 7.5, incline: null, resistance: null, sessionId: null });
  const mealId = insertRow(schema.nutritionMeal, { slot: 'LUNCH', status: 'EATEN', date: '2026-01-10', eatenAt: 1_768_017_600_000, note: '회사 앞' });
  insertRow(schema.nutritionMeal, { slot: 'DINNER', status: 'SKIPPED', date: '2026-01-10', eatenAt: null, note: null });
  const food = { name: '닭가슴살', amount: '150g', kcal: 248, proteinG: 46.5, carbsG: 0, fatG: 5.4 };
  const empty = { kcal: null, proteinG: null, carbsG: null, fatG: null };
  insertRow(schema.nutritionMealItem, { mealId, ...food, source: 'AI_EDITED' });
  insertRow(schema.nutritionMealItem, { mealId, ...food, ...empty, name: '모르는 음식', source: 'MANUAL' });
  insertRow(schema.nutritionSavedFood, food);
  insertRow(schema.bodyWeight, { measuredAt: 1_768_000_000_000, weightKg: 72.35, date: '2026-01-10' });
  insertRow(schema.bodyGoal, { startDate: '2026-01-10', kcal: 2100, targetWeightKg: 68, weeklyLossKg: -0.25, proteinG: 130, sex: 'MALE', heightCm: 175.5, birthYear: 1995, activity: 'NORMAL' });
  insertRow(schema.bodyGoal, { startDate: '2026-01-11', kcal: 1900 });
  return { exerciseId, sessionId, sessionExerciseId, setId };
}

const wipe = () => {
  db.delete(schema.localSyncRejection).run();
  for (const { table } of [...SYNC_TABLES].reverse()) db.delete(table).run();
};

beforeAll(migrateDatabase);
beforeEach(async () => {
  // 앞 시험의 기록을 서버에서도 지운다.
  if (!getConnection() || getConnection()!.revoked) await pair('치우는 휴대폰');
  await eraseServerRecords(async () => {});
  await forgetConnection();
  wipe();
});

test('모든 종류의 기록을 올리고, 새 휴대폰에서 가져오면 한 칸도 다르지 않다', async () => {
  everything();
  await pair('이전 휴대폰');
  await sync();
  expect([error(), listRejections(), pending()]).toEqual([null, [], []]);
  const before = rows();
  for (const [i, { type }] of SYNC_TABLES.entries()) expect([type, before[i]!.length > 0]).toEqual([type, true]);

  wipe();
  await pair('새 휴대폰');
  await sync();
  expect(getConnection()?.importStep).toBe('ASK');
  expect(await restoreFromServer(() => {})).toBe(before.flat().length);
  expect(rows()).toEqual(before);
  await sync();
  expect(pending()).toEqual([]);
});

test('앱이 처음 넣는 기본 종목을 서버가 모두 받는다', async () => {
  seedExercises();
  await pair('휴대폰');
  await sync();
  expect([error(), listRejections(), (await serverRecords()).length]).toEqual([null, [], listExercises().length]);
});

test('고치고 지운 것이 서버에도 남고, 서버는 더 낮은 revision 을 무시한다', async () => {
  const { setId } = everything();
  await pair('휴대폰');
  await sync();
  const old = (await serverRecords()).find((r) => r.id === setId)!;
  updateRow(schema.workoutSet, setId, { reps: 12 });
  updateRow(schema.workoutSet, setId, { deleted: true });
  await sync();
  const onServer = async () => (await serverRecords()).find((r) => r.id === setId)!;
  expect(await onServer()).toMatchObject({ revision: 3, deleted: true, data: { reps: 12 } });
  const { applied, rejected } = await uploadChanges(getConnection()!.server, [old]);
  expect([applied.length, rejected]).toEqual([1, []]);
  expect(await onServer()).toMatchObject({ revision: 3, deleted: true });
});

test('서버가 거절한 기록과 딸린 기록만 남고 나머지는 올라가며, 고치면 받아들여진다', async () => {
  const { sessionExerciseId, setId } = everything();
  updateRow(schema.workoutSessionExercise, sessionExerciseId, { targetSets: 0 });
  await pair('휴대폰');
  await sync();
  const rejected = Object.fromEntries(listRejections().map((r) => [r.id, r]));
  expect(rejected[sessionExerciseId]).toMatchObject({ code: 'INVALID_DATA', message: expect.stringMatching(/^targetSets: /) });
  expect(rejected[setId]).toMatchObject({ code: 'PARENT_NOT_FOUND' });
  expect(Object.keys(rejected)).toHaveLength(3);
  expect(await serverRecords()).toHaveLength(rows().flat().length - 3);

  updateRow(schema.workoutSessionExercise, sessionExerciseId, { targetSets: 3 });
  await sync();
  expect([listRejections(), pending()]).toEqual([[], []]);
  expect(await serverRecords()).toHaveLength(rows().flat().length);
});

test('1MB 를 넘는 기록이 섞여 요청 전체가 거절돼도 그 기록만 빼고 올라간다', async () => {
  const ids = Array.from({ length: 9 }, (_, i) => exercise(`종목 ${i}`));
  updateRow(schema.workoutExercise, ids[4]!, { name: '가'.repeat(400_000) });
  await pair('휴대폰');
  await sync();
  expect(error()).toBeNull();
  expect(listRejections().map((r) => [r.id, r.code])).toEqual([[ids[4], 'REQUEST_TOO_LARGE']]);
  expect((await serverRecords()).map((r) => r.id).sort()).toEqual(ids.filter((id) => id !== ids[4]).sort());
});

test('기록이 많으면 나눠 올리고, 여러 쪽으로 나눠 받아도 빠짐없이 돌아온다', async () => {
  const { sessionExerciseId } = everything();
  for (let i = 0; i < 1100; i++) {
    insertRow(schema.workoutSet, { sessionExerciseId, setNumber: (i % 1000) + 1, weightKg: 60, reps: 10, isWarmup: false, rpe: null, completedAt: null });
  }
  await pair('이전 휴대폰');
  await sync();
  expect([error(), pending()]).toEqual([null, []]);
  const before = rows();
  wipe();
  await pair('새 휴대폰');
  const pages: number[] = [];
  await restoreFromServer((count) => pages.push(count));
  expect(pages.length).toBeGreaterThan(2);
  expect(rows()).toEqual(before);
});

test('다른 휴대폰을 등록하면 이전 휴대폰의 연결이 끊기고, 등록 코드는 한 번만 쓴다', async () => {
  const code = await pairingCode();
  await pairServer({ url, code }, '이전 휴대폰');
  await expect(pairServer({ url, code }, '또 다른 휴대폰')).rejects.toMatchObject({ code: 'PAIRING_CODE_INVALID', status: 400 });
  const old = getConnection()!.server;
  await pair('새 휴대폰');
  await expect(readSnapshot(old)).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });
  expect((await readSnapshot(getConnection()!.server)).items).toEqual([]);
});

test('가져오지 않기를 고르면 서버의 revision 을 이어받아 휴대폰의 값이 남는다', async () => {
  saveBodyWeight('2026-01-10', 72, null);
  const backup = db.select().from(schema.bodyWeight).get()!;
  await pair('이전 휴대폰');
  await sync();
  for (const kg of [71, 70]) saveBodyWeight('2026-01-10', kg, null);
  await sync();

  wipe();
  db.insert(schema.bodyWeight).values(backup).run();
  saveBodyWeight('2026-01-10', 75, null);
  await pair('새 휴대폰');
  await sync();
  await skipRestore(() => {});
  await sync();
  expect(await serverRecords()).toMatchObject([{ revision: 4, data: { weightKg: 75 } }]);
  expect(pending()).toEqual([]);
});

test('서버의 기록을 지우면 토큰도 끊기고, 휴대폰의 기록은 남아 다시 올릴 수 있다', async () => {
  everything();
  await pair('휴대폰');
  await sync();
  const { server } = getConnection()!;
  const before = rows().flat().length;
  await eraseServerRecords(sync);
  expect(getConnection()).toBeNull();
  await expect(readSnapshot(server)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  expect(rows().flat()).toHaveLength(before);
  await pair('휴대폰');
  await sync();
  expect(await serverRecords()).toHaveLength(before);
});

test('휴대폰만 지우고 다시 연결하면 서버에서 모두 돌아온다', async () => {
  const { exerciseId } = everything();
  await pair('휴대폰');
  await sync();
  const sets = db.select().from(schema.workoutSet).all();
  await wipePhone();
  expect(db.select().from(schema.workoutSet).all()).toEqual([]);
  await pair('휴대폰');
  await restoreFromServer(() => {});
  expect(db.select().from(schema.workoutSet).all()).toEqual(sets);
  expect(db.select().from(schema.workoutExercise).where(eq(schema.workoutExercise.id, exerciseId)).all()).toHaveLength(1);
});
