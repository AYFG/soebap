import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { getQuestion, insertQuestion, listConversations, listQuestions } from '@/entities/question';
import { forgetConnection, getConnection, saveConnection } from '@/entities/server-connection';
import { ask, canRetry, describeAskError, resumeQuestion, retryQuestion, useAskState } from '@/features/ask-question';
import { ApiError } from '@/shared/api';
import { db, migrateDatabase, schema, SYNC_TABLES } from '@/shared/db';

import { availability } from '../pages/ask/model/availability';

type Sent = { method: string; path: string; body: { id: string; conversationId: string; question: string } | null };
type Reply = (sent: Sent) => Response | Promise<Response>;

const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
const fail = (status: number, code: string): Reply => () => json({ status, code }, status);
const answered = (answer: string): Reply => ({ body }) => json({ ...body, status: 'ANSWERED', answer, askedAt: '2030-01-01T00:00:00Z' });

let replies: Reply[] = [];
let sent: Sent[] = [];
const nothing = () => Promise.resolve();
const idle = () => vi.waitFor(() => expect(useAskState.getState().runningId).toBeNull());
const lastOf = (conversationId: string) => listQuestions(conversationId).at(-1)!;

beforeAll(async () => {
  await migrateDatabase();
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer t');
    const request: Sent = {
      method: init.method!,
      path: url.replace('https://soebap.example/api/v1/assistant', ''),
      body: init.body ? (JSON.parse(init.body as string) as Sent['body']) : null,
    };
    sent.push(request);
    return replies.shift()!(request);
  });
});

beforeEach(async () => {
  vi.useRealTimers();
  db.delete(schema.localQuestion).run();
  await forgetConnection();
  saveConnection({ url: 'https://soebap.example', token: 't' });
  [replies, sent] = [[], []];
});

test('기록을 먼저 올리고 물으며, 이어서 물으면 같은 대화에 쌓인다', async () => {
  const order: string[] = [];
  replies = [(s) => (order.push('ask'), answered('3번 했습니다.')(s)), answered('한 번 더 했습니다.')];
  const id = ask('  이번 주 운동량 어때? ', null, async () => void order.push('upload'))!;
  // 답이 오기 전에는 다른 질문을 받지 않는다
  expect(ask('지난주는?', id, nothing)).toBeNull();
  await idle();
  expect(order).toEqual(['upload', 'ask']);
  expect(ask('지난주보다는?', id, nothing)).toBe(id);
  await idle();
  expect(listQuestions(id).map((q) => [q.question, q.answer])).toEqual([
    ['이번 주 운동량 어때?', '3번 했습니다.'],
    ['지난주보다는?', '한 번 더 했습니다.'],
  ]);
  expect(sent.map((s) => [s.method, s.path, s.body?.conversationId])).toEqual([['POST', '/questions', id], ['POST', '/questions', id]]);
  expect(sent[0]!.body!.id).not.toBe(sent[1]!.body!.id);
});

test('빈 질문과 1000자를 넘는 질문은 보내지 않는다', () => {
  expect([ask('  ', null, nothing), ask('가'.repeat(1001), null, nothing)]).toEqual([null, null]);
  expect(listConversations()).toEqual([]);
});

test('Q2 실패하면 까닭을 적고, 다시 시킬 때만 같은 id 로 보낸다', async () => {
  replies = [() => Promise.reject(new Error('끊김')), fail(502, 'ASSISTANT_FAILED'), answered('답')];
  const id = ask('질문', null, nothing)!;
  await idle();
  expect(lastOf(id)).toMatchObject({ answer: null, error: 'NETWORK' });
  await retryQuestion(lastOf(id).id, nothing);
  expect(lastOf(id).error).toBe('ASSISTANT_FAILED');
  await retryQuestion(lastOf(id).id, nothing);
  expect(lastOf(id)).toMatchObject({ answer: '답', error: null });
  expect(new Set(sent.map((s) => s.body!.id)).size).toBe(1);
  // 답한 질문은 다시 보내지 않는다
  await retryQuestion(lastOf(id).id, nothing);
  expect(sent).toHaveLength(3);
});

test('서버가 아직 답하는 중이면 끝날 때까지 확인해 답을 받는다', async () => {
  vi.useFakeTimers();
  const state = (status: string, answer?: string): Reply => () => json({ questions: [{ id: row.id, status, answer }] });
  const row = insertQuestion('질문', null);
  replies = [fail(409, 'QUESTION_IN_PROGRESS'), state('RUNNING'), state('ANSWERED', '늦은 답')];
  const done = retryQuestion(row.id, nothing);
  await vi.advanceTimersByTimeAsync(3000);
  await done;
  expect(getQuestion(row.id)!.answer).toBe('늦은 답');
  expect(sent.map((s) => s.method)).toEqual(['POST', 'GET', 'GET']);
  expect(sent[1]!.path).toBe(`/conversations/${row.conversationId}`);
});

test('답을 기다리다 앱이 꺼졌으면 새로 묻지 않고 답을 찾는다', async () => {
  const [found, failed, lost] = ['a', 'b', 'c'].map((q) => insertQuestion(q, null)) as [ReturnType<typeof insertQuestion>, ReturnType<typeof insertQuestion>, ReturnType<typeof insertQuestion>];
  replies = [
    () => json({ questions: [{ id: found.id, status: 'ANSWERED', answer: '찾은 답' }] }),
    () => json({ questions: [{ id: failed.id, status: 'FAILED' }] }),
    fail(404, 'CONVERSATION_NOT_FOUND'),
  ];
  for (const q of [found, failed, lost]) await resumeQuestion(q.id);
  expect(getQuestion(found.id)!.answer).toBe('찾은 답');
  expect(getQuestion(failed.id)!.error).toBe('ASSISTANT_FAILED');
  expect(canRetry(getQuestion(lost.id)!.error!)).toBe(true);
  expect(describeAskError(getQuestion(lost.id)!.error!)).toContain('전해지지 않았습니다');
  expect(sent.every((s) => s.method === 'GET')).toBe(true);
});

test('중지된 토큰이면 연결이 끊긴 것으로 적는다', async () => {
  replies = [fail(401, 'UNAUTHORIZED')];
  ask('질문', null, nothing);
  await idle();
  expect(getConnection()!.revoked).toBe(true);
});

test('대화는 최근 것부터 첫 질문을 제목으로 모으고, 동기화하지 않는다', () => {
  const first = insertQuestion('첫 대화', null, 1000);
  insertQuestion('둘째 대화', null, 2000);
  insertQuestion('이어서', first.conversationId, 3000);
  expect(listConversations().map((c) => [c.title, c.lastAskedAt])).toEqual([['첫 대화', 3000], ['둘째 대화', 2000]]);
  expect(SYNC_TABLES.map((t) => t.table as unknown)).not.toContain(schema.localQuestion);
});

test('물을 수 없는 까닭을 나눈다', () => {
  const usage = { configured: true, month: '2030-01', questions: 1, inputTokens: 1, outputTokens: 1, costUsd: 1, limitUsd: 5, resetsAt: '2030-01-31T15:00:00Z', foodEstimates: { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, callsToday: 0, dailyLimit: 100 } };
  const kind = (over: object) => availability({ connected: true, usage, error: null, ...over }).kind;
  expect(kind({})).toBe('READY');
  expect(kind({ connected: undefined })).toBe('LOADING');
  expect(kind({ usage: undefined })).toBe('LOADING');
  expect(kind({ connected: false })).toBe('NOT_CONNECTED');
  expect(kind({ usage: { ...usage, configured: false } })).toBe('NOT_CONFIGURED');
  expect(kind({ usage: { ...usage, costUsd: 5 } })).toBe('LIMIT');
  expect(kind({ usage: { ...usage, limitUsd: 0, costUsd: 0 } })).toBe('LIMIT');
  expect(kind({ error: new ApiError('NETWORK', 0, null) })).toBe('ERROR');
  expect(kind({ error: new ApiError('NOT_FOUND', 404, null) })).toBe('OLD_SERVER');
  expect(describeAskError('MONTHLY_LIMIT_REACHED')).toContain('다음 달');
  expect(canRetry('MONTHLY_LIMIT_REACHED')).toBe(false);
});
