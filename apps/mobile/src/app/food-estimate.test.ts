import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { forgetConnection, getConnection, saveConnection } from '@/entities/server-connection';
import { describeBasis, estimatedNutrients, foodValues, getMealItem, getEstimate, listEstimates, updateMealItem, wantEstimate, type Food } from '@/entities/meal';
import { describeWanted, estimateFood, fillEstimates, useFillState } from '@/features/estimate-food';
import { cellsToFill, estimatedCells, setName, setNutrient, sourceOf, startDraft, toFood } from '@/features/log-meal/model/food-draft';
import { addFoods, removeFood, saveEditedFood } from '@/features/log-meal/model/log-meal';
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
  expect(await estimateFood(food)).toMatchObject({ notice: expect.stringContaining('서버에 연결') });
  expect(sent).toEqual([]);
});

test('이름과 중량을 보내고 중량 전체의 값을 받는다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  answer = () => reply({ kcal: 315, proteinG: 5.7, carbsG: 69.3, fatG: 0.6 });
  expect(await estimateFood(food)).toEqual({ estimate: { kcal: 315, proteinG: 5.7, carbsG: 69.3, fatG: 0.6, grams: null, understoodAs: null } });
  expect(sent).toEqual([{ foods: [{ name: '흰쌀밥', grams: 210 }] }]);
  // 음식이 아니면 값이 모두 비어 온다
  answer = () => reply({ kcal: null, proteinG: null, carbsG: null, fatG: null });
  expect(await estimateFood(food)).toMatchObject({ notice: expect.stringContaining('모르는 음식') });
});

test('추정하지 못하면 까닭을 알린다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  const notice = async (status: number, code: string) => {
    answer = fail(status, code);
    return (await estimateFood(food) as { notice: string }).notice;
  };
  expect(await notice(503, 'ESTIMATE_NOT_CONFIGURED')).toContain('API 키');
  expect(await notice(429, 'DAILY_LIMIT_REACHED')).toContain('횟수');
  expect(await notice(404, 'NOT_FOUND')).toContain('새 버전');
  expect(await notice(502, 'ESTIMATE_FAILED')).toBe('계산하지 못했습니다.');
  answer = () => {
    throw new Error('연결 안 됨');
  };
  expect(await estimateFood(food)).toMatchObject({ notice: expect.stringContaining('연결되지 않습니다') });
  expect(getConnection()?.revoked).toBe(false);
  expect(await notice(401, 'UNAUTHORIZED')).toContain('다시 연결');
  expect(getConnection()?.revoked).toBe(true);
});

test('다시 시키면 저장해 둔 값을 쓰지 않게 하고, 그것을 모르는 옛 서버에는 그냥 다시 묻는다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  answer = () => (sent.length === 1 ? fail(400, 'INVALID_REQUEST')() : reply({ kcal: 315, proteinG: 5.7, carbsG: 69.3, fatG: 0.6 }));
  expect(await estimateFood(food, true)).toMatchObject({ estimate: { kcal: 315 } });
  expect(sent).toEqual([{ foods: [{ name: '흰쌀밥', grams: 210, refresh: true }] }, { foods: [{ name: '흰쌀밥', grams: 210 }] }]);
});

test('중량이 없으면 1인분으로 물어 인분을 곱하고, 다르게 적은 양은 이름에 붙여 묻는다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  answer = () => reply({ grams: 200, gramsEstimated: true, understoodAs: '김치찌개', kcal: 301, proteinG: 5.7, carbsG: 700, fatG: 0.5 });
  expect(await estimateFood({ name: '김치찌개', amount: '1.5인분' })).toEqual({ estimate: { kcal: 452, proteinG: 8.6, carbsG: 999.9, fatG: 0.8, grams: 300, understoodAs: null } });
  await estimateFood({ name: '밥', amount: '1공기' });
  await estimateFood({ name: '두부', amount: '약 150g' });
  expect(sent).toEqual([{ foods: [{ name: '김치찌개' }] }, { foods: [{ name: '밥 1공기' }] }, { foods: [{ name: '두부', grams: 150 }] }]);
  // 중량이 꼭 있어야 하는 옛 서버
  answer = fail(400, 'INVALID_REQUEST');
  expect(await estimateFood({ name: '김치찌개', amount: '1인분' })).toMatchObject({ notice: expect.stringContaining('중량') });
});

const VALUES = { kcal: 315, proteinG: 5.7, carbsG: 69.3, fatG: 0.6 };
const NONE = { kcal: null, proteinG: null, carbsG: null, fatG: null };
const target = { date: '2030-01-10', slot: 'LUNCH' as const, eatenAt: null };
const add = (values: Partial<Food> = {}) => addFoods(target, [{ ...food, ...NONE, ...values }]).itemIds[0]!;
const item = (id: string) => {
  const { source, ...rest } = getMealItem(id)!;
  return { ...foodValues({ ...rest }), source };
};
const wanted = () => listEstimates().filter((e) => e.wanted.length > 0).map((e) => [e.itemId, e.error]);

test('값 없이 저장한 음식은 연결되면 뒤에서 채우고, 서버로 다시 보낸다', async () => {
  const id = add();
  await fillEstimates();
  expect([sent, wanted()]).toEqual([[], [[id, null]]]);
  saveConnection({ url: 'https://soebap.example', token: 't' });
  answer = () => reply(VALUES);
  const { revision } = getMealItem(id)!;
  await fillEstimates();
  expect(item(id)).toEqual({ ...food, ...VALUES, source: 'AI' });
  expect([getMealItem(id)!.revision > revision, wanted(), estimatedNutrients(getMealItem(id)!, getEstimate(id))]).toEqual([true, [], ['kcal', 'proteinG', 'carbsG', 'fatG']]);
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
  wantEstimate(getMealItem(enough)!);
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
  expect([wanted(), state()]).toEqual([[[id, null]], expect.stringContaining('횟수')]);
  answer = () => {
    throw new Error('꺼짐');
  };
  await fillEstimates();
  expect([wanted(), state()]).toEqual([[[id, null]], expect.stringContaining('연결되지 않습니다')]);
  answer = () => reply(NONE);
  await vi.advanceTimersByTimeAsync(60_000);
  expect([wanted(), state('UNKNOWN_FOOD')]).toEqual([[[id, 'UNKNOWN_FOOD']], '모르는 음식이라 계산하지 못했습니다.']);
  answer = () => reply(VALUES);
  const next = add();
  await fillEstimates();
  expect([item(next).kcal, item(id).kcal]).toEqual([315, null]);
  wantEstimate(getMealItem(id)!);
  await fillEstimates();
  expect([item(id).kcal, wanted()]).toEqual([315, []]);
});

const info = { source: null, toFill: [], estimated: [], guess: null };

test('고치는 화면을 연 사이 채운 값은 빈 칸으로 덮지 않고, 되돌리면 추정 표시도 돌아온다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  const id = add();
  const opened = getMealItem(id)!;
  answer = () => reply({ ...VALUES, understoodAs: '쌀밥' });
  await fillEstimates();
  const undo = saveEditedFood(opened, { ...info, food: { ...food, ...NONE, kcal: 200 } });
  expect([item(id), getEstimate(id)]).toMatchObject([{ kcal: 200, proteinG: 5.7 }, { estimated: ['proteinG', 'carbsG', 'fatG'], understoodAs: '쌀밥' }]);
  undo();
  expect([item(id).kcal, getEstimate(id)?.estimated.length]).toEqual([315, 4]);
  // 있던 값을 일부러 지운 칸은 비운 채로 둔다.
  saveEditedFood(getMealItem(id)!, { ...info, food: { ...food, ...VALUES, kcal: null } });
  expect(item(id).kcal).toBeNull();
});

test('이름을 고쳐 저장하면 새 이름으로 채우고, 고치지 않은 음식은 채우던 것을 잇는다', async () => {
  const id = add();
  saveEditedFood(getMealItem(id)!, { ...info, food: { ...food, ...NONE } });
  expect(wanted()).toEqual([[id, null]]);
  saveEditedFood(getMealItem(id)!, { ...info, food: { ...food, ...NONE, name: '현미밥', kcal: 280 }, toFill: ['proteinG', 'carbsG', 'fatG'] });
  saveConnection({ url: 'https://soebap.example', token: 't' });
  answer = () => reply(VALUES);
  await fillEstimates();
  expect(sent).toEqual([{ foods: [{ name: '현미밥', grams: 210 }] }]);
  expect(item(id)).toMatchObject({ name: '현미밥', kcal: 280, proteinG: 5.7 });
});

test('무엇을 기준으로 계산했는지 한 줄로 적는다', () => {
  expect(describeBasis('1인분', { grams: 210, understoodAs: null })).toBe('1인분 약 210g 기준');
  expect(describeBasis('반', { grams: 100, understoodAs: '닭가슴살' })).toBe('닭가슴살로 계산 · 반 약 100g 기준');
  expect(['쌀밥', '두부', 'BLT'].map((understoodAs) => describeBasis('1인분', { grams: null, understoodAs }))).toEqual(['쌀밥으로 계산', '두부로 계산', 'BLT(으)로 계산']);
  expect(describeBasis('200g', { grams: null, understoodAs: null })).toBeNull();
});

test('추정한 값을 직접 고쳐 저장하면 추정 표시가 빠지고, 다시 열어 이름을 바꿔도 그 값은 남는다', async () => {
  saveConnection({ url: 'https://soebap.example', token: 't' });
  const id = addFoods(target, [{ ...food, ...NONE, amount: '1인분' }]).itemIds[0]!;
  answer = () => reply({ ...VALUES, gramsEstimated: true });
  await fillEstimates();
  const open = () => startDraft(getMealItem(id)!, { estimated: estimatedNutrients(getMealItem(id)!, getEstimate(id)), guess: getEstimate(id) });
  const edited = setNutrient(open(), 'kcal', '99');
  saveEditedFood(getMealItem(id)!, { food: toFood(edited)!, source: sourceOf(edited), toFill: cellsToFill(edited), estimated: estimatedCells(edited), guess: edited.guess });
  expect(getEstimate(id)).toMatchObject({ estimated: ['proteinG', 'carbsG', 'fatG'], grams: 210 });
  expect(toFood(setName(open(), '현미밥'))).toMatchObject({ kcal: 99, proteinG: null });
});
