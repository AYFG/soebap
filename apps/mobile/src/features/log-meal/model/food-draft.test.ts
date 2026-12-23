import { expect, test } from 'vitest';

import { describeExtra, estimateTarget, fillEstimate, isEstimated, setGrams, setName, setNutrient, setServing, sourceOf, startDraft, toFood } from './food-draft';

const typed = (name: string, grams: string) => setGrams(setName(startDraft(null), name), grams);
const ESTIMATE = { kcal: 300, proteinG: 6.4, carbsG: 66, fatG: 1.2 };
const target = { name: '현미밥', grams: 200 };
const filled = () => fillEstimate(typed('현미밥', '200'), target, ESTIMATE);

test('중량을 적으면 g 으로 저장하고, 비우면 인분으로 돌아간다', () => {
  expect(toFood(typed('현미밥', '200'))).toEqual({ name: '현미밥', amount: '200g', kcal: null, proteinG: null });
  expect(toFood(setGrams(typed('현미밥', '200'), ''))?.amount).toBe('1인분');
  expect(toFood(setServing(typed('현미밥', '200'), '2인분'))?.amount).toBe('2인분');
  expect(['0', '-1', 'a'].map((g) => toFood(typed('현미밥', g)))).toEqual([null, null, null]);
});

test('이름과 중량이 모두 있고 빈 칸이 있을 때만 추정한다', () => {
  expect(estimateTarget(typed('', '200'))).toBeNull();
  expect(estimateTarget(typed('현미밥', ''))).toBeNull();
  expect(estimateTarget(typed(' 현미밥 ', '200'))).toEqual(target);
  expect(estimateTarget(filled())).toBeNull();
});

test('추정한 값은 빈 칸에만 넣고, 직접 적은 값은 덮어쓰지 않는다', () => {
  const draft = fillEstimate(setNutrient(typed('현미밥', '200'), 'kcal', '280'), target, ESTIMATE);
  expect(toFood(draft)).toMatchObject({ kcal: 280, proteinG: 6.4 });
  expect(toFood(setGrams(draft, '100'))).toMatchObject({ kcal: 280, proteinG: 3.2 });
  expect(isEstimated(setNutrient(draft, 'proteinG', '7'))).toBe(false);
});

test('늦게 온 추정은 이름이나 중량이 바뀌었으면 버린다', () => {
  expect(isEstimated(fillEstimate(typed('현미밥', '300'), target, ESTIMATE))).toBe(false);
  expect(isEstimated(fillEstimate(typed('쌀밥', '200'), target, ESTIMATE))).toBe(false);
});

test('중량을 바꾸면 추정한 값도 비례해 바뀌고, 이름을 바꾸면 비우고 다시 추정한다', () => {
  // '200' 을 지우고 '300' 을 적는 도중의 값이 섞이지 않는다
  const draft = ['20', '2', '', '3', '30', '300'].reduce(setGrams, filled());
  expect(toFood(draft)).toEqual({ name: '현미밥', amount: '300g', kcal: 450, proteinG: 9.6 });
  const renamed = setName(draft, '쌀밥');
  expect(toFood(renamed)).toMatchObject({ kcal: null, proteinG: null });
  expect(estimateTarget(renamed)).toEqual({ name: '쌀밥', grams: 300 });
});

test('저장한 음식은 다시 추정하지 않고, 중량을 바꾸면 비례해 바꾼다', () => {
  const saved = startDraft({ name: '두부', amount: '약 150g', kcal: 180, proteinG: 13 });
  expect(toFood(saved)?.amount).toBe('약 150g');
  expect(estimateTarget(setName(saved, '두부조림'))).toBeNull();
  expect(toFood(setGrams(saved, '300'))).toEqual({ name: '두부', amount: '300g', kcal: 360, proteinG: 26 });
  expect(toFood(setGrams(startDraft({ name: '밥', amount: '1공기', kcal: 300, proteinG: 6 }), '210'))).toMatchObject({ amount: '210g', kcal: 300 });
});

test('탄수화물과 지방은 중량에 맞춰 보여주기만 하고, 출처는 추정인지 고친 것인지 남긴다', () => {
  expect(describeExtra(filled())).toBe('탄수화물 66g · 지방 1.2g');
  expect(describeExtra(setGrams(filled(), '100'))).toBe('탄수화물 33g · 지방 0.6g');
  expect([describeExtra(setName(filled(), '쌀밥')), describeExtra(setServing(filled(), '1인분'))]).toEqual([null, null]);
  expect([sourceOf(typed('현미밥', '200')), sourceOf(filled()), sourceOf(setNutrient(filled(), 'kcal', '280'))]).toEqual([null, 'AI', 'AI_EDITED']);
});
