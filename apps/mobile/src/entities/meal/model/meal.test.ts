import { expect, test } from 'vitest';

import { changeAmount, describeNutrition, missingSlots, slotAt, sumFoods, type DayMeal } from './meal';

const at = (hour: number) => new Date(2030, 0, 1, hour, 30).getTime();

test('끼니는 시각에 맞춰 고른다', () => {
  expect([3, 4, 10, 11, 14, 15, 17, 20, 21].map((h) => slotAt(at(h)))).toEqual([
    'SNACK', 'BREAKFAST', 'BREAKFAST', 'LUNCH', 'LUNCH', 'SNACK', 'DINNER', 'DINNER', 'SNACK',
  ]);
});

test('칼로리를 모르는 음식은 0 이 아니라 따로 센다', () => {
  const known = { kcal: 300, proteinG: 10.1, carbsG: 40.2, fatG: null };
  const sum = sumFoods([known, { kcal: null, proteinG: 0.2, carbsG: null, fatG: null }]);
  expect(sum).toEqual({ kcal: 300, proteinG: 10.3, carbsG: 40.2, fatG: null, unknown: { kcal: 1, proteinG: 0, carbsG: 1, fatG: 2 } });
  expect(describeNutrition(sum)).toBe('300kcal · 단백질 10.3g · 탄수화물 40.2g');
  expect(describeNutrition(sumFoods([]))).toBe('');
});

test('확인하지 않은 사진이 있는 끼니는 기록이 없는 것으로 본다', () => {
  const meals: DayMeal[] = [
    { slot: 'BREAKFAST', status: 'SKIPPED', items: [] },
    { slot: 'LUNCH', status: 'EATEN', items: [] },
    { slot: 'DINNER', status: 'NONE', items: [] },
    { slot: 'SNACK', status: 'NONE', items: [] },
  ];
  expect(missingSlots(meals, [])).toEqual(['DINNER']);
  expect(missingSlots(meals, ['LUNCH', 'SNACK', null])).toEqual(['LUNCH', 'DINNER']);
});

test('양을 바꾸면 칼로리와 단백질도 비율대로 바뀐다', () => {
  const food = { amount: '1인분', kcal: 301, proteinG: 12.5, carbsG: 40, fatG: null };
  expect(changeAmount(food, '1.5인분')).toEqual({ amount: '1.5인분', kcal: 452, proteinG: 18.8, carbsG: 60, fatG: null });
  expect(changeAmount({ ...food, kcal: null }, '0.5인분')).toEqual({ amount: '0.5인분', kcal: null, proteinG: 6.3, carbsG: 20, fatG: null });
  expect(changeAmount({ ...food, amount: '한 줌' }, '2인분')).toMatchObject({ amount: '2인분', kcal: 602, proteinG: 25, carbsG: 80 });
  expect(changeAmount({ ...food, amount: '2인분' }, '약 150g')).toMatchObject({ amount: '약 150g', kcal: 151, proteinG: 6.3, carbsG: 20 });
});
