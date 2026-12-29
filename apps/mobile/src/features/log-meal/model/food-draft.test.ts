import { expect, test } from 'vitest';

import { asksAgain, asksServing, cellsToFill, cellsToRedo, estimatedCells, estimatesItself, estimateTarget, fillEstimate, setGrams, setName, setNutrient, setServing, sourceOf, startDraft, toFood } from './food-draft';

const typed = (name: string, grams: string) => setGrams(setName(startDraft(null), name), grams);
const ESTIMATE = { kcal: 300, proteinG: 6.4, carbsG: 66, fatG: 1.2, grams: null, understoodAs: null };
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
  expect([estimatesItself(typed('현미밥', '')), estimatesItself(filled())]).toEqual([true, false]);
});

test('M3 추정한 값은 빈 칸에만 넣고, 직접 적은 값은 덮어쓰지 않는다', () => {
  const draft = fillEstimate(setNutrient(typed('현미밥', '200'), 'kcal', '280'), target, ESTIMATE);
  expect(toFood(draft)).toMatchObject({ kcal: 280, proteinG: 6.4 });
  expect(toFood(setGrams(draft, '100'))).toMatchObject({ kcal: 280, proteinG: 3.2 });
  expect(toFood(setNutrient(draft, 'carbsG', '50'))).toMatchObject({ carbsG: 50, fatG: 1.2 });
});

test('늦게 온 추정은 이름이나 중량이 바뀌었으면 버린다', () => {
  expect(estimatedCells(fillEstimate(typed('현미밥', '300'), target, ESTIMATE))).toEqual([]);
  expect(estimatedCells(fillEstimate(typed('쌀밥', '200'), target, ESTIMATE))).toEqual([]);
});

test('M2 중량을 바꾸면 추정한 값도 비례해 바뀌고, 이름을 바꾸면 비우고 다시 추정한다', () => {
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
  expect(estimatesItself(setName(saved, '두부조림'))).toBe(false);
  expect(toFood(setGrams(saved, '300'))).toEqual({ name: '두부', amount: '300g', kcal: 360, proteinG: 26, carbsG: 16, fatG: 20 });
  expect(toFood(setGrams(startDraft({ name: '밥', amount: '1공기', kcal: 300, proteinG: 6, carbsG: 65, fatG: 1 }), '210'))).toMatchObject({ amount: '210g', kcal: 300 });
});

test('탄수화물과 지방이 없던 때의 기록은 열거나 고쳐도 저절로 추정하지 않고, 시키면 그 칸만 채운다', () => {
  const old = startDraft({ name: '현미밥', amount: '200g', kcal: 280, proteinG: 6, carbsG: null, fatG: null });
  expect([estimatesItself(old), estimatesItself(setGrams(old, '100')), estimateTarget(old)]).toEqual([false, false, target]);
  const asked = fillEstimate(old, target, ESTIMATE, cellsToRedo(old, false));
  expect(toFood(asked)).toEqual({ name: '현미밥', amount: '200g', kcal: 280, proteinG: 6, carbsG: 66, fatG: 1.2 });
  expect(sourceOf(asked)).toBeNull();
  const empty = startDraft({ name: '현미밥', amount: '200g', kcal: null, proteinG: null, carbsG: null, fatG: null });
  expect([estimatesItself(empty), estimatesItself(setGrams(empty, '100'))]).toEqual([false, true]);
});

test('추정한 값을 지우면 비운 채로 두고, 시킬 때만 다시 채운다', () => {
  const cleared = setNutrient(filled(), 'kcal', '');
  expect([toFood(cleared)?.kcal, estimatesItself(cleared), toFood(fillEstimate(cleared, target, ESTIMATE))?.kcal]).toEqual([null, false, null]);
  expect(toFood(setGrams(cleared, '100'))).toMatchObject({ kcal: null, proteinG: 3.2 });
  expect(toFood(fillEstimate(cleared, target, ESTIMATE, cellsToRedo(cleared, false)))?.kcal).toBe(300);
});

test('기록할 수 있는 범위를 넘는 추정은 최댓값으로 둔다', () => {
  const huge = fillEstimate(typed('설탕', '9999'), { name: '설탕', amount: '9999g' }, { ...ESTIMATE, kcal: 39_996, proteinG: 0, carbsG: 9999, fatG: 0 });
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

test('M4 기다리지 않고 저장하면 빈 칸을 뒤에서 채우고, 일부러 지운 칸은 뺀다', () => {
  expect(cellsToFill(setNutrient(typed('현미밥', ''), 'kcal', '280'))).toEqual(['proteinG', 'carbsG', 'fatG']);
  expect([cellsToFill(filled()), cellsToFill(setNutrient(filled(), 'kcal', ''))]).toEqual([[], []]);
  expect(cellsToFill(startDraft({ name: '현미밥', amount: '200g', kcal: null, proteinG: null, carbsG: null, fatG: null }))).toEqual([]);
});

test('짐작한 중량을 고치면 비율로 바꾸지 않고 새 중량으로 다시 묻고, 직접 적은 중량이면 비례해 바꾼다', () => {
  const ramen = { kcal: 495, proteinG: 10, carbsG: 77, fatG: 16, grams: 550, understoodAs: null };
  const draft = fillEstimate(setName(startDraft(null), '라면'), { name: '라면', amount: '1인분' }, ramen);
  expect(setServing(draft, '2인분').guess?.grams).toBe(1100);
  const weighed = setGrams(draft, '120');
  expect([toFood(weighed)?.kcal, estimatesItself(weighed), cellsToFill(weighed).length, weighed.guess]).toEqual([null, true, 4, null]);
  const answered = fillEstimate(weighed, { name: '라면', amount: '120g' }, { ...ramen, kcal: 564, grams: null });
  expect([toFood(answered)?.kcal, toFood(setGrams(answered, '60'))?.kcal]).toEqual([564, 282]);
  // 저장했다가 다시 열어도 같고, 직접 적은 칸은 그대로 둔다.
  const saved = startDraft({ name: '라면', amount: '1인분', kcal: 500, proteinG: 10, carbsG: 77, fatG: 16 }, { estimated: ['carbsG', 'fatG'], guess: { grams: 550, understoodAs: null } });
  const reopened = setGrams(saved, '120');
  expect([toFood(reopened), estimatesItself(reopened), cellsToFill(reopened)]).toMatchObject([{ kcal: 500, proteinG: 10, carbsG: null }, true, ['carbsG', 'fatG']]);
  expect(setName(draft, '현미밥').guess).toBeNull();
});

test('이름에 양이 있으면 인분을 고르게 하지 않고, 이미 다른 인분이면 보여준다', () => {
  const asks = (name: string) => asksServing(setName(startDraft(null), name));
  expect(['계란 2개', '계란2개', '밥 한 공기', '밥 두공기', '소주 1병', '콜라 355ml', '된장찌개 2인분', '계란 2개랑 밥'].filter(asks)).toEqual([]);
  expect(['계란', '7곡밥', '네모 스낵', '한우', '3분 카레', '두부', '세모김밥', '2% 우유'].filter((n) => !asks(n))).toEqual([]);
  expect(asksServing(setName(setServing(startDraft(null), '2인분'), '계란 2개'))).toBe(true);
  // 중량을 적었으면 고를 일이 없고, 지우면 다시 고른다.
  const weighed = setGrams(setName(startDraft(null), '계란'), '150');
  expect([asksServing(weighed), asksServing(setGrams(weighed, ''))]).toEqual([false, true]);
});

test('저장한 음식의 이름을 고치면 추정한 칸은 다시 추정하고, 직접 적은 칸은 두고 묻는다', () => {
  const food = { name: '닭가슴쌀', amount: '200g', kcal: 500, proteinG: 6, carbsG: 66, fatG: 1.2 };
  const all = setName(startDraft(food, { estimated: ['kcal', 'proteinG', 'carbsG', 'fatG'] }), '현미밥');
  expect([toFood(all)?.kcal, estimatesItself(all), asksAgain(all, food.name)]).toEqual([null, true, false]);
  const some = setName(startDraft(food, { estimated: ['proteinG', 'carbsG', 'fatG'] }), '현미밥');
  const refilled = fillEstimate(some, target, { ...ESTIMATE, proteinG: 7 });
  expect(toFood(refilled)).toMatchObject({ kcal: 500, proteinG: 7 });
  expect([asksAgain(refilled, food.name), asksAgain(startDraft(food), food.name), asksAgain(refilled, null)]).toEqual([true, false, false]);
  // 다시 계산하겠다고 하면 직접 적은 칸도 바꾼다.
  const redone = fillEstimate(refilled, target, ESTIMATE, cellsToRedo(refilled, true));
  expect([toFood(redone)?.kcal, estimatedCells(redone).length, asksAgain(redone, food.name)]).toEqual([300, 4, false]);
});

test('다시 계산은 추정한 칸만 바꾸고 직접 고친 칸은 두며, 고친 칸은 추정 표시가 빠진다', () => {
  const draft = setNutrient(filled(), 'kcal', '280');
  expect([estimatedCells(draft), cellsToRedo(draft, false)]).toEqual([['proteinG', 'carbsG', 'fatG'], ['proteinG', 'carbsG', 'fatG']]);
  expect(toFood(fillEstimate(draft, target, { ...ESTIMATE, proteinG: 9 }, cellsToRedo(draft, false)))).toMatchObject({ kcal: 280, proteinG: 9 });
});
