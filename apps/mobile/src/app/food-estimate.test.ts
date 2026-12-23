import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { forgetConnection, getConnection, saveConnection } from '@/entities/server-connection';
import { estimateFood } from '@/features/estimate-food';
import { migrateDatabase } from '@/shared/db';

const food = { name: '흰쌀밥', grams: 210 };
let sent: unknown[] = [];
let answer: () => Response;

const reply = (values: object) => new Response(JSON.stringify({ estimated: true, foods: [{ ...food, ...values }] }));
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
  expect(sent).toEqual([{ foods: [food] }]);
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
