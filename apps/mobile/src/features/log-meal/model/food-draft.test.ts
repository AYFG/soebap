import { expect, test } from 'vitest';

import { allowBlanks, cellsToFill, estimatesItself, estimateTarget, fillEstimate, isEstimated, setGrams, setName, setNutrient, setServing, sourceOf, startDraft, toFood } from './food-draft';

const typed = (name: string, grams: string) => setGrams(setName(startDraft(null), name), grams);
const ESTIMATE = { kcal: 300, proteinG: 6.4, carbsG: 66, fatG: 1.2 };
const target = { name: '현미밥', amount: '200g' };
const filled = () => fillEstimate(typed('현미밥', '200'), target, ESTIMATE);

test('중량을 적으면 g 으로 저장하고, 비우면 인분으로 돌아간다', () => {
  expect(toFood(typed('현미밥', '200'))).toEqual({ name: '현미밥', amount: '200g', kcal: null, proteinG: null, carbsG: null, fatG: null });
  expect(toFood(setGrams(typed('현미밥', '200'), ''))?.amount).toBe('1인분');
  expect(toFood(setServing(typed('현미밥', '200'), '2인분'))?.amount).toBe('2인분');
  expect(['0', '-1', 'a'].map((g) => toFood(typed('현미밥', g)))).toEqual([null, null, null]);
});

test('이름과 빈 칸이 있을 때만 추정하고, 중량이 없으면 인분으로 묻는다', () => {
  expect(estimateTarget(typed('', '200'))).toBeNull();
  expect(estimateTarget(typed('현미밥', ''))).toEqual({ name: '현미밥', amount: '1인분' });
  expect(estimateTarget(typed('현미밥', '0'))).toBeNull();
  expect(estimateTarget(typed(' 현미밥 ', '200'))).toEqual(target);
  expect(estimateTarget(filled())).toBeNull();
});

test('추정한 값은 빈 칸에만 넣고, 직접 적은 값은 덮어쓰지 않는다', () => {
  const draft = fillEstimate(setNutrient(typed('현미밥', '200'), 'kcal', '280'), target, ESTIMATE);
  expect(toFood(draft)).toMatchObject({ kcal: 280, proteinG: 6.4 });
  expect(toFood(setGrams(draft, '100'))).toMatchObject({ kcal: 280, proteinG: 3.2 });
  expect(toFood(setNutrient(draft, 'carbsG', '50'))).toMatchObject({ carbsG: 50, fatG: 1.2 });
});

test('늦게 온 추정은 이름이나 중량이 바뀌었으면 버린다', () => {
  expect(isEstimated(fillEstimate(typed('현미밥', '300'), target, ESTIMATE))).toBe(false);
  expect(isEstimated(fillEstimate(typed('쌀밥', '200'), target, ESTIMATE))).toBe(false);
});

test('중량을 바꾸면 추정한 값도 비례해 바뀌고, 이름을 바꾸면 비우고 다시 추정한다', () => {
  // '200' 을 지우고 '300' 을 적는 도중의 값이 섞이지 않는다
  const draft = ['20', '2', '', '3', '30', '300'].reduce(setGrams, filled());
  expect(toFood(draft)).toEqual({ name: '현미밥', amount: '300g', kcal: 450, proteinG: 9.6, carbsG: 99, fatG: 1.8 });
  const renamed = setName(draft, '쌀밥');
  expect(toFood(renamed)).toMatchObject({ kcal: null, proteinG: null, carbsG: null, fatG: null });
  expect(estimateTarget(renamed)).toEqual({ name: '쌀밥', amount: '300g' });
});

test('저장한 음식은 다시 추정하지 않고, 중량을 바꾸면 비례해 바꾼다', () => {
  const saved = startDraft({ name: '두부', amount: '약 150g', kcal: 180, proteinG: 13, carbsG: 8, fatG: 10 });
  expect(toFood(saved)?.amount).toBe('약 150g');
  expect(estimateTarget(setName(saved, '두부조림'))).toBeNull();
  expect(toFood(setGrams(saved, '300'))).toEqual({ name: '두부', amount: '300g', kcal: 360, proteinG: 26, carbsG: 16, fatG: 20 });
  expect(toFood(setGrams(startDraft({ name: '밥', amount: '1공기', kcal: 300, proteinG: 6, carbsG: 65, fatG: 1 }), '210'))).toMatchObject({ amount: '210g', kcal: 300 });
});

test('탄수화물과 지방이 없던 때의 기록은 열거나 고쳐도 저절로 추정하지 않고, 시키면 그 칸만 채운다', () => {
  const old = startDraft({ name: '현미밥', amount: '200g', kcal: 280, proteinG: 6, carbsG: null, fatG: null });
  expect([estimatesItself(old), estimatesItself(setGrams(old, '100')), estimateTarget(old)]).toEqual([false, false, target]);
  const asked = fillEstimate(allowBlanks(old), target, ESTIMATE);
  expect(toFood(asked)).toEqual({ name: '현미밥', amount: '200g', kcal: 280, proteinG: 6, carbsG: 66, fatG: 1.2 });
  expect(sourceOf(asked)).toBeNull();
  const empty = startDraft({ name: '현미밥', amount: '200g', kcal: null, proteinG: null, carbsG: null, fatG: null });
  expect([estimatesItself(empty), estimatesItself(setGrams(empty, '100'))]).toEqual([false, true]);
});

test('추정한 값을 지우면 비운 채로 두고, 시킬 때만 다시 채운다', () => {
  const cleared = setNutrient(filled(), 'kcal', '');
  expect([toFood(cleared)?.kcal, estimatesItself(cleared), toFood(fillEstimate(cleared, target, ESTIMATE))?.kcal]).toEqual([null, false, null]);
  expect(toFood(setGrams(cleared, '100'))).toMatchObject({ kcal: null, proteinG: 3.2 });
  expect(toFood(fillEstimate(allowBlanks(cleared), target, ESTIMATE))?.kcal).toBe(300);
});

test('기록할 수 있는 범위를 넘는 추정은 최댓값으로 둔다', () => {
  const huge = fillEstimate(typed('설탕', '9999'), { name: '설탕', amount: '9999g' }, { kcal: 39_996, proteinG: 0, carbsG: 9999, fatG: 0 });
  expect(toFood(huge)).toMatchObject({ kcal: 20_000, carbsG: 999.9, fatG: 0 });
});

test('출처는 추정한 그대로인지 고친 것인지 남긴다', () => {
  expect([sourceOf(typed('현미밥', '200')), sourceOf(filled()), sourceOf(setNutrient(filled(), 'fatG', '2'))]).toEqual([null, 'AI', 'AI_EDITED']);
});

test('인분으로 추정한 값은 인분을 바꾸면 비례하고, 중량을 적으면 버리고 다시 추정한다', () => {
  const draft = fillEstimate(setName(startDraft(null), '현미밥'), { name: '현미밥', amount: '1인분' }, ESTIMATE);
  expect(toFood(setServing(draft, '2인분'))).toEqual({ name: '현미밥', amount: '2인분', kcal: 600, proteinG: 12.8, carbsG: 132, fatG: 2.4 });
  const weighed = setGrams(draft, '150');
  expect([toFood(weighed)?.kcal, estimateTarget(weighed), estimatesItself(weighed)]).toEqual([null, { name: '현미밥', amount: '150g' }, true]);
});

test('기다리지 않고 저장하면 빈 칸을 뒤에서 채우고, 일부러 지운 칸은 뺀다', () => {
  expect(cellsToFill(setNutrient(typed('현미밥', ''), 'kcal', '280'))).toEqual(['proteinG', 'carbsG', 'fatG']);
  expect([cellsToFill(filled()), cellsToFill(setNutrient(filled(), 'kcal', ''))]).toEqual([[], []]);
  expect(cellsToFill(startDraft({ name: '현미밥', amount: '200g', kcal: null, proteinG: null, carbsG: null, fatG: null }))).toEqual([]);
});
