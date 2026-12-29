import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { listBodyWeights } from '@/entities/body-weight';
import { listExercises, seedExercises } from '@/entities/exercise';
import { getPhoto, insertPhotos, saveAnalysis } from '@/entities/meal-photo';
import { getQuestion, insertQuestion, listConversations, updateQuestion } from '@/entities/question';
import { createRoutine } from '@/entities/routine';
import { describeEraseError, forgetConnection, getConnection, saveConnection, setImportStep } from '@/entities/server-connection';
import { setNotificationSetting } from '@/entities/setting';
import { getActiveWorkout } from '@/entities/workout';
import { listPending } from '@/entities/sync-record';
import { ask, deleteConversation, useAskState } from '@/features/ask-question';
import { eraseRecords, eraseServerRecords, wipePhone } from '@/features/erase-data';
import { saveBodyWeight } from '@/features/log-body-weight/model/log-body-weight';
import { recordFoods } from '@/features/log-meal/model/log-meal';
import { startWorkout } from '@/features/start-workout';
import { upload } from '@/features/upload-changes';
import { db, migrateDatabase, schema } from '@/shared/db';

const files = vi.hoisted(() => ({ cleared: 0 }));
vi.mock('@/shared/photos', () => ({ removeUnusedPhotos: (used: Set<string>) => void (files.cleared += used.size === 0 ? 1 : 0), removeTemporaryPhotos: () => {} }));
vi.mock('@/shared/files', () => ({ removeTemporaryExports: () => {} }));

type Reply = () => Response | Promise<Response>;
const status = (code: number, name = ''): Reply => () => (code === 204 ? new Response(null, { status: 204 }) : new Response(JSON.stringify({ code: name }), { status: code }));
const lost: Reply = () => Promise.reject(new TypeError('끊김'));

let replies: Reply[] = [];
let sent: string[] = [];
const settle = () => upload({ retryRejected: false });
const failure = (work: Promise<unknown>) => work.then(() => null, (e: unknown) => describeEraseError(e));
const connect = () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  setImportStep(null);
};
const tables = (Object.values(schema) as unknown[]).filter((t): t is SQLiteTable => t instanceof SQLiteTable);
const counts = () => Object.fromEntries(tables.map((t) => [getTableConfig(t).name, db.select().from(t).all().length] as const).filter(([, n]) => n > 0));

beforeAll(async () => {
  await migrateDatabase();
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    sent.push(`${init.method} ${url.replace('https://soebap.example/api/v1', '')}`);
    return replies.shift()!();
  });
});
beforeEach(async () => {
  await wipePhone();
  [replies, sent, files.cleared] = [[], [], 0];
});

const photo = { id: 'p', date: '2030-01-10', slot: null, takenAt: null, confirmedAt: null, foods: null, draft: null, itemIds: null, analysisError: null };

test('휴대폰의 기록을 모두 지우면 기본 종목만 남고, 서버에는 아무것도 보내지 않는다', async () => {
  const first = listExercises()[0]!;
  startWorkout(createRoutine([first.id]));
  recordFoods({ date: '2030-01-10', slot: 'LUNCH', eatenAt: 1 }, [{ name: '김밥', amount: '1줄', kcal: 480, proteinG: 14, carbsG: null, fatG: null }]);
  saveBodyWeight('2030-01-10', 70, null);
  insertPhotos([photo]);
  insertQuestion('질문', null);
  setNotificationSetting('restEnd', false);
  connect();
  expect(getActiveWorkout()).not.toBeNull();

  await wipePhone();
  await settle();
  expect(Object.keys(counts())).toEqual(['workout_exercise']);
  expect(listExercises().map((e) => e.name)).toContain(first.name);
  expect([getConnection(), getActiveWorkout(), sent, files.cleared]).toEqual([null, null, [], 1]);

  // 늦게 온 분석과 답이 되살리지 않는다.
  saveAnalysis('p', []);
  updateQuestion('q', { answer: '늦은 답' });
  expect([getPhoto('p'), getQuestion('q')]).toEqual([null, null]);
  await wipePhone();
  seedExercises();
  expect(Object.keys(counts())).toEqual(['workout_exercise']);
});

test('서버의 기록을 지우면 연결만 끊기고, 남은 기록은 저절로 올라가지 않는다', async () => {
  saveBodyWeight('2030-01-10', 70, null);
  connect();
  replies = [status(204)];
  const during: Promise<void>[] = [];
  const done = eraseServerRecords(async () => {
    // 지우는 동안에는 새로 올리지 않는다.
    during.push(settle());
    await Promise.all(during);
  });
  await done;
  expect([getConnection(), listBodyWeights('2030-01-01', '2030-01-31').length, sent]).toEqual([null, 1, ['DELETE /my-data']]);
  saveBodyWeight('2030-01-11', 71, null);
  await settle();
  expect(sent).toHaveLength(1);
});

test('올리던 것이 끝난 다음에 지우고, 남은 묶음은 보내지 않는다', async () => {
  for (let i = 0; i < 3; i++) saveBodyWeight(`2030-01-1${i}`, 70, null);
  connect();
  let release = () => {};
  replies = [() => new Promise((resolve) => (release = () => resolve(new Response(JSON.stringify({ applied: listPending({ skipRejected: false }).map((k) => ({ ...k, revision: 1 })), rejected: [] }))))), status(204)];
  const uploading = settle();
  const erasing = eraseServerRecords(settle);
  await new Promise((r) => setTimeout(r, 20));
  expect(sent).toEqual(['POST /sync/changes']);
  release();
  await Promise.all([uploading, erasing]);
  expect(sent).toEqual(['POST /sync/changes', 'DELETE /my-data']);
  // 지우는 중에 온 결과는 적지 않는다. 서버에는 이제 없다.
  expect(listPending({ skipRejected: false }).filter((k) => k.type === 'body_weight')).toHaveLength(3);
});

test('처음 보낸 요청이 401이면 이미 끊긴 휴대폰이고, 답을 못 받고 다시 보낸 요청이 401이면 확인하지 못한 것이다', async () => {
  connect();
  replies = [status(401, 'UNAUTHORIZED')];
  expect(await failure(eraseServerRecords(settle))).toContain('이미 연결이 끊긴');
  expect(getConnection()).toMatchObject({ revoked: true, eraseAsked: false });

  connect();
  replies = [lost, status(401, 'UNAUTHORIZED')];
  expect(await failure(eraseServerRecords(settle))).toContain('지웠는지 알 수 없습니다');
  expect(getConnection()).toMatchObject({ revoked: false, eraseAsked: true });
  await failure(eraseServerRecords(settle));
  expect(getConnection()).toMatchObject({ revoked: true, eraseAsked: true });
  await forgetConnection();
  connect();
  expect(getConnection()?.eraseAsked).toBe(false);
});

test('지우는 기능이 없는 서버면 새 버전으로 바꾸라고 하고 연결을 둔다', async () => {
  connect();
  replies = [status(404, 'NOT_FOUND')];
  expect(await failure(eraseServerRecords(settle))).toContain('새 버전');
  expect(getConnection()).toMatchObject({ revoked: false, eraseAsked: false });
});

test('대화는 서버에서 지운 다음에 휴대폰에서 지우고, 지우지 못하면 남긴다', async () => {
  const [a, b] = ['하나', '둘'].map((q) => {
    const row = insertQuestion(q, null);
    updateQuestion(row.id, { answer: '답' });
    return row.conversationId;
  }) as [string, string];
  connect();
  replies = [lost, status(405), status(204)];
  expect(await failure(deleteConversation(a))).toContain('알 수 없습니다');
  expect(await failure(deleteConversation(a))).toContain('새 버전');
  expect(listConversations()).toHaveLength(2);
  const done = deleteConversation(a);
  expect(ask('지우는 동안 묻기', a, async () => {})).toBeNull();
  await done;
  expect([listConversations().map((c) => c.id), sent.at(-1), useAskState.getState().deleting]).toEqual([[b], `DELETE /assistant/conversations/${a}`, false]);

  await forgetConnection();
  await deleteConversation(b);
  await deleteConversation(b);
  expect([listConversations(), sent.length]).toEqual([[], 3]);
});

test('답을 기다리는 대화는 서버에 새로 남을 수 있어 지우지 않는다', async () => {
  const { id, conversationId } = insertQuestion('질문', null);
  connect();
  await expect(deleteConversation(conversationId)).rejects.toThrow();
  expect([listConversations().length, sent]).toEqual([1, []]);
  updateQuestion(id, { error: 'NETWORK' });
  replies = [status(204)];
  await deleteConversation(conversationId);
  expect(listConversations()).toEqual([]);
});

test('D6 둘 다 지울 때는 서버에서 지웠다는 204 를 받은 다음에만 휴대폰을 지운다', async () => {
  const days = () => listBodyWeights('2030-01-01', '2030-01-31').length;
  saveBodyWeight('2030-01-10', 70, null);
  connect();
  // 프록시가 준 200 은 지웠다는 답이 아니다.
  replies = [lost, status(503), status(200)];
  for (let i = 0; i < 3; i++) {
    expect(await failure(eraseRecords('BOTH', settle))).toContain('휴대폰의 기록은 그대로');
    expect([days(), getConnection()?.eraseAsked]).toEqual([1, true]);
  }
  let left = 0;
  replies = [() => ((left = days()), new Response(null, { status: 204 }))];
  await eraseRecords('BOTH', settle);
  expect([left, days(), getConnection()]).toEqual([1, 0, null]);

  saveBodyWeight('2030-01-10', 70, null);
  connect();
  replies = [status(204)];
  await eraseRecords('SERVER', settle);
  expect(days()).toBe(1);
  await eraseRecords('PHONE', settle);
  expect([days(), sent.length]).toEqual([0, 5]);
});
