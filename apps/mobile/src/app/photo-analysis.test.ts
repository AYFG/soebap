import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { getPhoto, insertPhotos, listPhotoIds, removeLostPhotos, updatePhoto } from '@/entities/meal-photo';
import { forgetConnection, getConnection, saveConnection } from '@/entities/server-connection';
import { analyzePhotos, describeAnalysis, retryAnalysis, useAnalysisState } from '@/features/analyze-meal-photo';
import { db, migrateDatabase, schema } from '@/shared/db';

vi.mock('@/shared/photos', () => ({ readForAnalysis: async (id: string) => new TextEncoder().encode(id) }));

const FOODS = [{ name: '현미밥', amount: '1공기', kcal: 300, proteinG: 6.5, carbsG: 65, fatG: 0.6, confidence: 'HIGH' }];
const ok = (foods: unknown = FOODS) => new Response(JSON.stringify({ foods }));
const fail = (status: number, code: string, retryAfter?: number) =>
  new Response(JSON.stringify({ code, status }), { status, headers: retryAfter ? { 'Retry-After': String(retryAfter) } : {} });

let answers: (() => Response)[] = [];
let sent: string[] = [];

const add = (...ids: string[]) =>
  insertPhotos(ids.map((id) => ({ id, date: '2030-01-10', slot: null, takenAt: null, confirmedAt: null, foods: null, draft: null, itemIds: null, analysisError: null })));
const connect = () => saveConnection({ url: 'https://soebap.example', token: 't' });

beforeAll(async () => {
  await migrateDatabase();
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect([url, new Headers(init.headers).get('Content-Type')]).toEqual(['https://soebap.example/api/v1/meal-analyses', 'image/jpeg']);
    sent.push(new TextDecoder().decode(init.body as Uint8Array));
    return (answers.shift() ?? ok)();
  });
});
beforeEach(async () => {
  vi.useFakeTimers({ now: Date.now() + 100_000_000 });
  db.delete(schema.localMealPhoto).run();
  await forgetConnection();
  [answers, sent] = [[], []];
  useAnalysisState.setState({ runningId: null, paused: null });
});

test('연결했을 때만 한 장씩 분석하고 결과를 사진에 둔다', async () => {
  add('a', 'b');
  await analyzePhotos();
  expect(sent).toEqual([]);
  connect();
  answers = [ok, () => ok([])];
  await analyzePhotos();
  expect([sent, getPhoto('a')?.foods, getPhoto('b')?.foods]).toEqual([['a', 'b'], FOODS, []]);
  await analyzePhotos();
  expect(sent).toHaveLength(2);
});

test('요금이 나왔을 수 있는 실패는 저절로 반복하지 않고 다시 시킬 때만 보낸다', async () => {
  add('a', 'b');
  connect();
  answers = [() => fail(502, 'ANALYSIS_FAILED'), () => fail(504, 'ANALYSIS_TIMEOUT')];
  await analyzePhotos();
  await analyzePhotos();
  expect([sent, getPhoto('a')?.analysisError, getPhoto('b')?.analysisError]).toEqual([['a', 'b'], 'ANALYSIS_FAILED', 'ANALYSIS_TIMEOUT']);
  retryAnalysis('a');
  await vi.waitFor(() => expect(getPhoto('a')?.foods).toEqual(FOODS));
  expect(sent).toEqual(['a', 'b', 'a']);
});

test('서버가 바쁘거나 횟수를 다 쓰면 알려준 시간 뒤에 이어서 한다', async () => {
  add('a');
  connect();
  answers = [() => fail(429, 'ANALYSIS_BUSY', 5), () => fail(429, 'DAILY_LIMIT_REACHED', 3600)];
  await analyzePhotos();
  await analyzePhotos();
  expect([sent.length, getPhoto('a')?.analysisError]).toEqual([1, null]);
  await vi.advanceTimersByTimeAsync(5200);
  expect([sent.length, useAnalysisState.getState().paused]).toEqual([2, 'DAILY_LIMIT_REACHED']);
  await vi.advanceTimersByTimeAsync(3_601_000);
  expect([sent.length, getPhoto('a')?.foods, useAnalysisState.getState().paused]).toEqual([3, FOODS, null]);
});

test('쓸 수 없는 서버는 대기 목록에 두고, 중지된 토큰이면 멈춘다', async () => {
  add('a', 'b');
  connect();
  answers = [() => fail(503, 'ANALYSIS_UNAVAILABLE'), () => fail(401, 'UNAUTHORIZED')];
  await analyzePhotos();
  expect([sent, getPhoto('a')?.analysisError]).toEqual([['a'], null]);
  await analyzePhotos();
  expect([sent, getConnection()?.revoked, getPhoto('a')?.analysisError]).toEqual([['a', 'a'], true, null]);
});

test('분석 상태를 한 줄로 보여준다', () => {
  const waiting = { foods: null, draft: null, analysisError: null };
  const state = { connected: true, running: false, paused: null };
  expect(describeAnalysis(waiting, { ...state, connected: false })).toBeNull();
  expect(describeAnalysis(waiting, state)).toBe('분석을 기다리는 중');
  expect(describeAnalysis(waiting, { ...state, running: true })).toBe('분석하는 중');
  expect(describeAnalysis({ ...waiting, analysisError: 'ANALYSIS_FAILED' }, state)).toBe('분석하지 못했습니다');
  expect(describeAnalysis({ foods: [], draft: null, analysisError: null }, state)).toBe('음식을 찾지 못했습니다');
});

test('백업에서 돌아와 파일이 없는 사진은 치우고, 확인할 음식이 있으면 둔다', () => {
  add('확인함', '분석 전', '음식 있음', '파일 있음');
  updatePhoto('확인함', { confirmedAt: 1, foods: [] });
  updatePhoto('음식 있음', { draft: [] });
  removeLostPhotos((id) => id === '파일 있음');
  expect(listPhotoIds().sort()).toEqual(['음식 있음', '파일 있음']);
});
