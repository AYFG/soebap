import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { createMeal, createMealItem, findMeal, listDayMeals, listMealItems, NUTRIENTS } from '@/entities/meal';
import { getQuestion, listQuestions, updateSuggestion } from '@/entities/question';
import { forgetConnection, saveConnection } from '@/entities/server-connection';
import { ask, resumeQuestion, useAskState } from '@/features/ask-question';
import type { Question as Answered } from '@/shared/api';
import { db, migrateDatabase, schema } from '@/shared/db';

import { estimatedCells, fillEstimate, setGrams, setNutrient, startDraft } from '../features/log-meal/model/food-draft';
import { editedSource, removeFood } from '../features/log-meal/model/log-meal';
import { findAddedAt, findAddedElsewhere, logSuggestion } from '../features/log-meal/model/log-suggestion';
import { describeEstimated } from '../pages/ask/model/estimated';

type Suggested = NonNullable<Answered['mealSuggestions']>[number];

const DATE = '2030-01-28';
const chicken: Suggested['foods'][number] = { name: '닭가슴살', grams: 150, gramsEstimated: false, kcal: 180, proteinG: 34.5, carbsG: 0, fatG: 3.9, statedValues: [] };
const rice: Suggested['foods'][number] = { name: '흰쌀밥', grams: 210, gramsEstimated: true, kcal: 315, proteinG: 5.7, carbsG: 69.3, fatG: 0.6, statedValues: [] };
const lunch: Suggested = { date: DATE, slot: 'LUNCH', foods: [chicken, rice] };

let answer: object = {};
let conversation: string | null = null;
const nothing = () => Promise.resolve();

/** 제안이 있는 답을 받는다. */
async function receive(mealSuggestions?: Suggested[]) {
  answer = mealSuggestions ? { mealSuggestions } : {};
  conversation = ask('먹었어', conversation, nothing)!;
  await vi.waitFor(() => expect(useAskState.getState().runningId).toBeNull());
  return listQuestions(conversation).at(-1)!.id;
}
const at = (questionId: string, index = 0) => ({ questionId, index });
const stateOf = (id: string) => getQuestion(id)!.mealSuggestions![0]!.state;
const eaten = (slot: 'LUNCH' | 'DINNER' = 'LUNCH') => {
  const meal = findMeal(DATE, slot);
  return meal ? listMealItems(meal.id).map((i) => `${i.name} ${i.amount}`) : [];
};

beforeAll(async () => {
  await migrateDatabase();
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const row = { status: 'ANSWERED', answer: '답', askedAt: '2030-01-28T04:10:00Z', ...answer };
    return new Response(JSON.stringify(init.method === 'GET' ? { questions: [{ id: 'q', ...row }] } : { ...JSON.parse(init.body as string), ...row }));
  });
});

beforeEach(async () => {
  for (const table of [schema.localQuestion, schema.nutritionMealItem, schema.nutritionMeal]) db.delete(table).run();
  await forgetConnection();
  saveConnection({ url: 'https://soebap.example', token: 't' });
  conversation = null;
});

test('제안이 없는 답은 전과 같다', async () => {
  expect(getQuestion(await receive())).toMatchObject({ answer: '답', mealSuggestions: null, error: null });
});

test('제안은 누르기 전에는 기록하지 않고, 한 번만 들어간다', async () => {
  const id = await receive([lunch]);
  expect(eaten()).toEqual([]);
  expect(logSuggestion(at(id), { replace: false })).not.toBeNull();
  expect(logSuggestion(at(id), { replace: false })).toBeNull();
  expect(eaten()).toEqual(['닭가슴살 150g', '흰쌀밥 210g']);
  expect(stateOf(id)).toBe('ADDED');
  const [first] = listMealItems(findMeal(DATE, 'LUNCH')!.id);
  expect(first).toMatchObject({ kcal: 180, proteinG: 34.5, carbsG: 0, fatG: 3.9, source: 'AI' });
});

test('되돌리면 기록이 없어지고 다시 넣을 수 있다', async () => {
  const id = await receive([lunch]);
  logSuggestion(at(id), { replace: false })!();
  expect([eaten(), findMeal(DATE, 'LUNCH'), stateOf(id)]).toEqual([[], null, null]);
  expect(logSuggestion(at(id), { replace: false })).not.toBeNull();
  expect(eaten()).toHaveLength(2);
});

test('끼니를 고르기 전에는 넣지 않는다', async () => {
  const id = await receive([{ ...lunch, slot: null }]);
  expect(logSuggestion(at(id), { replace: false })).toBeNull();
  updateSuggestion(id, 0, { slot: 'DINNER' });
  expect(logSuggestion(at(id), { replace: false })).not.toBeNull();
  expect([eaten('LUNCH'), eaten('DINNER').length]).toEqual([[], 2]);
});

test('끼니마다 따로 넣는다', async () => {
  const id = await receive([lunch, { ...lunch, slot: 'DINNER', foods: [rice] }]);
  logSuggestion(at(id, 1), { replace: false });
  expect([eaten('LUNCH'), eaten('DINNER')]).toEqual([[], ['흰쌀밥 210g']]);
  expect(getQuestion(id)!.mealSuggestions!.map((s) => s.state)).toEqual([null, 'ADDED']);
});

test('고쳐 말해 다시 받은 제안은 앞서 넣은 음식과 바꿀 수 있고, 되돌릴 수 있다', async () => {
  const before = await receive([lunch]);
  logSuggestion(at(before), { replace: false });
  const after = await receive([{ ...lunch, foods: [chicken, { ...rice, grams: 300, gramsEstimated: false }] }]);
  expect(findAddedAt(at(after), DATE, 'LUNCH')).toHaveLength(1);
  expect(findAddedAt(at(after), DATE, 'DINNER')).toEqual([]);
  const undo = logSuggestion(at(after), { replace: true })!;
  expect(eaten()).toEqual(['닭가슴살 150g', '흰쌀밥 300g']);
  expect([stateOf(before), stateOf(after)]).toEqual(['REPLACED', 'ADDED']);
  undo();
  expect(eaten()).toEqual(['닭가슴살 150g', '흰쌀밥 210g']);
  expect([stateOf(before), stateOf(after)]).toEqual(['ADDED', null]);
});

test('앞서 넣은 음식을 식단에서 지웠으면 바꿀 것이 없다', async () => {
  const before = await receive([lunch]);
  logSuggestion(at(before), { replace: false });
  for (const item of listMealItems(findMeal(DATE, 'LUNCH')!.id)) removeFood(item.id);
  const after = await receive([lunch]);
  expect(findAddedAt(at(after), DATE, 'LUNCH')).toEqual([]);
});

test('추정하지 못한 값은 비워 두고, 고치거나 직접 적으면 AI_EDITED 다', async () => {
  const id = await receive([{ ...lunch, foods: [{ ...rice, kcal: null, proteinG: null, carbsG: null, fatG: null }] }]);
  const [unknown] = getQuestion(id)!.mealSuggestions![0]!.foods;
  expect(NUTRIENTS.map((n) => unknown![n])).toEqual([null, null, null, null]);
  expect([unknown!.source, unknown!.amountGuessed]).toEqual(['AI', true]);
  expect(editedSource(unknown!, unknown!, null)).toBe('AI');
  expect(editedSource(unknown!, { ...unknown!, kcal: 300 }, null)).toBe('AI_EDITED');
});

test('앱이 꺼졌다 켜져 찾은 답에도 제안이 있다', async () => {
  answer = { mealSuggestions: [lunch] };
  db.insert(schema.localQuestion).values({ id: 'q', conversationId: 'c', question: '먹었어', askedAt: 1 }).run();
  await resumeQuestion('q');
  expect(getQuestion('q')!.mealSuggestions).toMatchObject([{ date: DATE, slot: 'LUNCH', state: null }]);
});

test('직접 말한 값에는 추정 표시를 붙이지 않고, 칼로리와 단백질을 둘 다 말했으면 MANUAL 이다', async () => {
  const unknown = { ...rice, kcal: null, proteinG: null, carbsG: null, fatG: null };
  const id = await receive([
    {
      ...lunch,
      foods: [
        rice,
        { ...rice, statedValues: ['kcal'] },
        { ...rice, statedValues: ['kcal', 'proteinG'] },
        { ...unknown, kcal: 200, statedValues: ['kcal'] },
        { ...rice, statedValues: ['kcal', 'proteinG', 'carbsG', 'fatG'] },
      ],
    },
  ]);
  const { foods } = getQuestion(id)!.mealSuggestions![0]!;
  expect(foods.map((f) => f.source)).toEqual(['AI', 'AI', 'MANUAL', 'AI', 'MANUAL']);
  const { all, noteOf } = describeEstimated(foods);
  expect([all, ...foods.map(noteOf)]).toEqual([false, ' · 추정: 칼로리, 단백질, 탄수화물, 지방', ' · 추정: 단백질, 탄수화물, 지방', ' · 추정: 탄수화물, 지방', '', '']);
  // 모두 추정했으면 한 번만 적고, 추정한 값이 없으면 적지 않는다
  expect([describeEstimated([foods[0]!]).all, describeEstimated([foods[0]!]).noteOf(foods[0]!)]).toEqual([true, '']);
  expect(describeEstimated([foods[4]!]).all).toBe(false);
  // 이 구분을 적기 전에 받은 제안
  expect(describeEstimated([{ ...foods[0]!, estimated: undefined }]).all).toBe(true);
  logSuggestion(at(id), { replace: false });
  expect(listMealItems(findMeal(DATE, 'LUNCH')!.id).map((i) => i.source)).toEqual(['AI', 'AI', 'MANUAL', 'AI', 'MANUAL']);
});

test('제안을 고치면 직접 적은 칸은 추정한 값에서 빠지고, 다시 추정한 칸은 들어간다', () => {
  const draft = startDraft({ name: '빵', amount: '100g', kcal: 200, proteinG: 5, carbsG: null, fatG: 3 });
  const before = ['proteinG', 'fatG'] as const;
  expect(estimatedCells(draft, before)).toEqual(['proteinG', 'fatG']);
  expect(estimatedCells(setGrams(draft, '200'), before)).toEqual(['proteinG', 'fatG']);
  expect(estimatedCells(setNutrient(draft, 'proteinG', '7'), before)).toEqual(['fatG']);
  const filled = fillEstimate(draft, { name: '빵', amount: '100g' }, { kcal: 1, proteinG: 1, carbsG: 40, fatG: 1 });
  expect(estimatedCells(filled, before)).toEqual(['proteinG', 'carbsG', 'fatG']);
});

test('같은 끼니가 두 줄인 날에도 바꾼 것을 되돌리면 원래 음식이 돌아온다', async () => {
  const shown = () => listDayMeals(DATE).find((m) => m.slot === 'LUNCH')!.items.map((i) => i.name).sort();
  const before = await receive([lunch]);
  logSuggestion(at(before), { replace: false });
  // 다른 휴대폰의 점심이 들어와 먼저 찾는 끼니가 된다.
  const other = createMeal({ date: DATE, slot: 'LUNCH', status: 'EATEN', eatenAt: null });
  db.update(schema.nutritionMeal).set({ id: '00000000-0000-7000-8000-000000000001' }).where(eq(schema.nutritionMeal.id, other)).run();
  createMealItem('00000000-0000-7000-8000-000000000001', { name: '김밥', amount: '1줄', kcal: 480, proteinG: null, carbsG: null, fatG: null });
  const all = ['김밥', '닭가슴살', '흰쌀밥'];
  expect(shown()).toEqual(all);

  const after = await receive([{ ...lunch, foods: [chicken] }]);
  const undo = logSuggestion(at(after), { replace: true })!;
  expect(shown()).toEqual(['김밥', '닭가슴살']);
  undo();
  expect(shown()).toEqual(all);
  expect([stateOf(before), stateOf(after)]).toEqual(['ADDED', null]);
  // 다시 바꿔도 같다.
  expect(findAddedAt(at(after), DATE, 'LUNCH')[0]!.liveIds).toHaveLength(2);
  logSuggestion(at(after), { replace: true });
  expect(shown()).toEqual(['김밥', '닭가슴살']);
});

test('끼니를 고쳐 말하면 같은 음식을 넣은 다른 끼니를 알린다', async () => {
  const before = await receive([lunch, { ...lunch, slot: 'BREAKFAST' }]);
  const suggestionOf = (id: string, i = 0) => getQuestion(id)!.mealSuggestions![i]!;
  logSuggestion(at(before), { replace: false });
  // 한 답에서 끼니마다 온 같은 음식은 고쳐 말한 것이 아니다.
  expect(findAddedElsewhere(at(before, 1), suggestionOf(before, 1))).toBeNull();
  const after = await receive([{ ...lunch, slot: 'DINNER', foods: [chicken] }, { ...lunch, slot: 'DINNER', foods: [{ ...chicken, name: '두부' }] }, lunch]);
  expect([0, 1, 2].map((i) => findAddedElsewhere(at(after, i), suggestionOf(after, i)))).toEqual([{ date: DATE, slot: 'LUNCH' }, null, null]);
  for (const item of listMealItems(findMeal(DATE, 'LUNCH')!.id)) removeFood(item.id);
  expect(findAddedElsewhere(at(after), suggestionOf(after))).toBeNull();
});
