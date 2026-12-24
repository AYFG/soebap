import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { forgetConnection, getConnection, saveConnection } from '@/entities/server-connection';
import { blankNutrients, foodValues, getMealItem, listWantedEstimates, updateMealItem, wantEstimate, type Food } from '@/entities/meal';
import { describeWanted, estimateFood, fillEstimates, useFillState } from '@/features/estimate-food';
import { addFoods, editFood, keepFilled, removeFood } from '@/features/log-meal/model/log-meal';
import { db, migrateDatabase, schema } from '@/shared/db';

const food = { name: '흰쌀밥', amount: '210g' };
let sent: unknown[] = [];
let answer: () => Response;

const reply = (values: object) => new Response(JSON.stringify({ estimated: true, foods: [{ name: '흰쌀밥', grams: 210, ...values }] }));
const fail = (status: number, code: string) => () => new Response(JSON.stringify({ code, status }), { status });

beforeAll(async () => {
  await migrateDatabase();
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(url).toBe('https://soebap.example/api/v1/food-estimates');
    sent.push(JSON.parse(init.body as string));
    return answer();
  });
});
beforeEach(async () => {
  await forgetConnection();
  vi.useFakeTimers();
  db.delete(schema.localFoodEstimate).run();
  useFillState.setState({ runningId: null, paused: null });
  sent = [];
});

test('연결하지 않았으면 보내지 않고 직접 적게 한다', async () => {
  expect(await estimateFood(food)).toMatchObject({ retry: false });
  expect(sent).toEqual([]);
});

test('이름과 중량을 보내고 중량 전체의 값을 받는다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  answer = () => reply({ kcal: 315, proteinG: 5.7, carbsG: 69.3, fatG: 0.6 });
  expect(await estimateFood(food)).toEqual({ estimate: { kcal: 315, proteinG: 5.7, carbsG: 69.3, fatG: 0.6 } });
  expect(sent).toEqual([{ foods: [{ name: '흰쌀밥', grams: 210 }] }]);
  // 음식이 아니면 값이 모두 비어 온다
  answer = () => reply({ kcal: null, proteinG: null, carbsG: null, fatG: null });
  expect(await estimateFood(food)).toMatchObject({ notice: expect.stringContaining('무슨 음식인지'), retry: false });
});

test('추정하지 못하면 까닭을 알리고, 다시 해 볼 만한 것만 다시 시킬 수 있다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  const retry = async (status: number, code: string) => {
    answer = fail(status, code);
    return (await estimateFood(food) as { retry: boolean }).retry;
  };
  expect(await retry(503, 'ESTIMATE_NOT_CONFIGURED')).toBe(false);
  expect(await retry(429, 'DAILY_LIMIT_REACHED')).toBe(false);
  expect(await retry(404, 'NOT_FOUND')).toBe(false);
  expect(await retry(429, 'ESTIMATE_BUSY')).toBe(true);
  expect(await retry(503, 'ESTIMATE_UNAVAILABLE')).toBe(true);
  expect(await retry(502, 'ESTIMATE_FAILED')).toBe(true);
  expect(await retry(504, 'ESTIMATE_TIMEOUT')).toBe(true);
  answer = () => {
    throw new Error('연결 안 됨');
  };
  expect(await estimateFood(food)).toMatchObject({ retry: true });
  expect(getConnection()?.revoked).toBe(false);
  expect(await retry(401, 'UNAUTHORIZED')).toBe(false);
  expect(getConnection()?.revoked).toBe(true);
});

test('중량이 없으면 1인분으로 물어 인분을 곱하고, 다르게 적은 양은 이름에 붙여 묻는다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  answer = () => reply({ gramsEstimated: true, kcal: 301, proteinG: 5.7, carbsG: 700, fatG: 0.5 });
  expect(await estimateFood({ name: '김치찌개', amount: '1.5인분' })).toEqual({ estimate: { kcal: 452, proteinG: 8.6, carbsG: 999.9, fatG: 0.8 } });
  await estimateFood({ name: '밥', amount: '1공기' });
  await estimateFood({ name: '두부', amount: '약 150g' });
  expect(sent).toEqual([{ foods: [{ name: '김치찌개' }] }, { foods: [{ name: '밥 1공기' }] }, { foods: [{ name: '두부', grams: 150 }] }]);
  // 중량이 꼭 있어야 하는 옛 서버
  answer = fail(400, 'INVALID_REQUEST');
  expect(await estimateFood({ name: '김치찌개', amount: '1인분' })).toMatchObject({ notice: expect.stringContaining('중량'), retry: false });
});

const VALUES = { kcal: 315, proteinG: 5.7, carbsG: 69.3, fatG: 0.6 };
const NONE = { kcal: null, proteinG: null, carbsG: null, fatG: null };
const target = { date: '2030-01-10', slot: 'LUNCH' as const, eatenAt: null };
const add = (values: Partial<Food> = {}) => addFoods(target, [{ ...food, ...NONE, ...values }]).itemIds[0]!;
const item = (id: string) => {
  const { source, ...rest } = getMealItem(id)!;
  return { ...foodValues({ ...rest }), source };
};
const wanted = () => listWantedEstimates().map((w) => [w.itemId, w.error]);

test('값 없이 저장한 음식은 연결되면 뒤에서 채우고, 서버로 다시 보낸다', async () => {
  const id = add();
  await fillEstimates();
  expect([sent, wanted()]).toEqual([[], [[id, null]]]);
  saveConnection({ url: 'https://soebap.example', token: 't' });
  answer = () => reply(VALUES);
  const { revision } = getMealItem(id)!;
  await fillEstimates();
  expect(item(id)).toEqual({ ...food, ...VALUES, source: 'AI' });
  expect([getMealItem(id)!.revision > revision, wanted()]).toEqual([true, []]);
  await fillEstimates();
  expect(sent).toHaveLength(1);
});

test('직접 적은 값은 덮어쓰지 않고, 칼로리와 단백질을 모두 적었으면 묻지 않는다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  answer = () => reply(VALUES);
  const some = add({ kcal: 280 });
  const enough = add({ kcal: 280, proteinG: 6 });
  await fillEstimates();
  expect([item(some), item(enough)]).toMatchObject([{ kcal: 280, proteinG: 5.7, source: 'AI_EDITED' }, { kcal: 280, carbsG: null, source: 'MANUAL' }]);
  // 이미 저장한 음식도 시키면 빈 칸만 채운다.
  wantEstimate(enough, blankNutrients(getMealItem(enough)!));
  await fillEstimates();
  expect(item(enough)).toMatchObject({ kcal: 280, proteinG: 6, carbsG: 69.3, fatG: 0.6, source: 'MANUAL' });
});

test('묻는 사이 고치면 고친 것으로 다시 묻고, 지우면 버린다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  const id = add();
  let first = true;
  answer = () => {
    if (first) updateMealItem(id, { amount: '100g' });
    first = false;
    return reply(sent.length === 1 ? VALUES : { ...VALUES, kcal: 150 });
  };
  await fillEstimates();
  expect([sent.length, item(id).kcal, item(id).amount]).toEqual([2, 150, '100g']);
  const gone = add();
  answer = () => {
    removeFood(gone);
    return reply(VALUES);
  };
  await fillEstimates();
  expect([getMealItem(gone)!.kcal, wanted()]).toEqual([null, []]);
});

test('서버 때문에 못 하면 두었다가 다시 묻고, 음식 때문이면 까닭을 남기고 다음으로 넘어간다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  const id = add();
  const state = (error: string | null = null) => describeWanted(error, { connected: true, running: false, paused: useFillState.getState().paused });
  answer = fail(429, 'DAILY_LIMIT_REACHED');
  await fillEstimates();
  expect([wanted(), state()]).toEqual([[[id, null]], '오늘 계산 횟수를 다 써서 내일 계산합니다']);
  answer = () => {
    throw new Error('꺼짐');
  };
  await fillEstimates();
  expect([wanted(), state()]).toEqual([[[id, null]], '서버의 답이 없어 나중에 다시 계산합니다']);
  answer = () => reply(NONE);
  await vi.advanceTimersByTimeAsync(60_000);
  expect([wanted(), state('UNKNOWN_FOOD')]).toEqual([[[id, 'UNKNOWN_FOOD']], '무슨 음식인지 몰라 계산하지 못함']);
  answer = () => reply(VALUES);
  const next = add();
  await fillEstimates();
  expect([item(next).kcal, item(id).kcal]).toEqual([315, null]);
  wantEstimate(id, blankNutrients(getMealItem(id)!));
  await fillEstimates();
  expect([item(id).kcal, wanted()]).toEqual([315, []]);
});

test('고치는 화면을 연 사이 채운 값은 빈 칸으로 덮지 않는다', () => {
  const opened = { ...food, ...NONE };
  const now = { ...food, ...VALUES };
  expect(keepFilled(opened, { ...opened, kcal: 200 }, now)).toEqual({ ...now, kcal: 200 });
  expect(keepFilled(opened, { ...opened, name: '현미밥' }, now)).toEqual({ ...opened, name: '현미밥' });
  // 있던 값을 일부러 지운 칸은 비운 채로 둔다.
  expect(keepFilled(now, { ...now, kcal: null }, now).kcal).toBeNull();
  const id = add();
  updateMealItem(id, VALUES);
  editFood(id, keepFilled(opened, opened, getMealItem(id)));
  expect(item(id)).toMatchObject(VALUES);
});
