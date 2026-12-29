import { sql } from 'drizzle-orm';
import { beforeAll, beforeEach, expect, test } from 'vitest';

import { getBodyWeight, getBodyWeightAverage, listBodyWeights } from '@/entities/body-weight';
import { getGoal, saveGoal, type GoalValues } from '@/entities/goal';
import { findLastMeal, findMeal, foodValues, getMeal, getMealItem, listDayMeals, listSavedFoods, saveFood, type Food, type MealSlot } from '@/entities/meal';
import { getPhoto, deletePhoto, insertPhotos, listPendingPhotos, listSavedPhotos, photoFoods, saveAnalysis, updatePhoto } from '@/entities/meal-photo';
import { getHabitualSkips } from '@/entities/setting';
import { confirmPhoto } from '@/features/confirm-meal-photo';
import { removeBodyWeight, saveBodyWeight } from '@/features/log-body-weight/model/log-body-weight';
import { addFoods, editFood, recordFoods, removeFood } from '@/features/log-meal/model/log-meal';
import { moveFood } from '@/features/log-meal/model/move-food';
import { moveMeal, removeMeal } from '@/features/log-meal/model/move-meal';
import { applyHabitualSkips, setHabitualSkip, skipMeal } from '@/features/skip-meal';
import { db, migrateDatabase, schema } from '@/shared/db';

const DAY = '2030-01-10';
const rice: Food = { name: '김밥', amount: '1인분', kcal: 480, proteinG: 14, carbsG: 70.5, fatG: 12 };
const meal = (slot: MealSlot, date = DAY) => listDayMeals(date).find((m) => m.slot === slot)!;

beforeAll(() => migrateDatabase());
beforeEach(() => {
  for (const t of [
    schema.nutritionMealItem, schema.nutritionMeal, schema.nutritionSavedFood,
    schema.bodyWeight, schema.bodyGoal, schema.localMealPhoto, schema.localSetting,
  ]) {
    db.delete(t).run();
  }
});

test('B1 체중은 하루에 하나이고, 다시 적으면 같은 기록을 고친다', () => {
  saveBodyWeight(DAY, 72.4, 1000);
  const { id } = getBodyWeight(DAY)!;
  const undo = saveBodyWeight(DAY, 72.1, 2000);
  expect(getBodyWeight(DAY)).toMatchObject({ id, weightKg: 72.1, revision: 2 });
  undo();
  expect(getBodyWeight(DAY)).toMatchObject({ id, weightKg: 72.4, measuredAt: 1000 });

  const restore = removeBodyWeight(DAY);
  expect(getBodyWeight(DAY)).toBeNull();
  restore();
  expect(getBodyWeight(DAY)).toMatchObject({ id, weightKg: 72.4 });
  // 지운 날에 다시 적어도 새 id 를 만들지 않는다
  removeBodyWeight(DAY);
  saveBodyWeight(DAY, 71, null);
  expect(listBodyWeights('2030-01-01', '2030-01-31').map((w) => w.id)).toEqual([id]);
});

test('B2 7일 평균은 기준일까지 7일만 본다', () => {
  saveBodyWeight('2030-01-03', 90, null);
  saveBodyWeight('2030-01-04', 70, null);
  saveBodyWeight(DAY, 72, null);
  saveBodyWeight('2030-01-11', 99, null);
  expect(getBodyWeightAverage(DAY)).toBe(71);
});

test('목표는 정한 날부터 적용하고, 지난 목표는 남긴다', () => {
  const values: GoalValues = {
    targetWeightKg: 70, weeklyLossKg: 0.5, kcal: 2000, proteinG: 130, sex: 'MALE', heightCm: 175, birthYear: 1995, activity: 'NORMAL',
  };
  saveGoal('2030-01-01', values);
  const undo = saveGoal(DAY, { ...values, kcal: 1900 });
  expect([getGoal('2029-12-31'), getGoal('2030-01-09')?.kcal, getGoal(DAY)?.kcal]).toEqual([null, 2000, 1900]);
  const again = saveGoal(DAY, { ...values, kcal: 1850 });
  expect(db.select().from(schema.bodyGoal).all()).toHaveLength(2);
  again();
  expect(getGoal(DAY)?.kcal).toBe(1900);
  undo();
  expect(getGoal(DAY)?.kcal).toBe(2000);
});

test('음식을 적고 지우고 되돌린다', () => {
  const undo = recordFoods({ date: DAY, slot: 'LUNCH', eatenAt: 5 }, [rice]);
  recordFoods({ date: DAY, slot: 'LUNCH', eatenAt: 9 }, [{ ...rice, name: '우유' }]);
  expect(meal('LUNCH')).toMatchObject({ status: 'EATEN', items: [{ name: '김밥' }, { name: '우유' }] });
  expect(findMeal(DAY, 'LUNCH')?.eatenAt).toBe(5);

  undo();
  expect(meal('LUNCH').items.map((i) => i.name)).toEqual(['우유']);
  const restore = removeFood(meal('LUNCH').items[0]!.id);
  expect(meal('LUNCH').status).toBe('NONE');
  restore();
  expect(meal('LUNCH')).toMatchObject({ status: 'EATEN', items: [{ name: '우유', source: 'MANUAL' }] });

  const { id, revision } = meal('LUNCH').items[0]!;
  editFood(id, { ...rice, name: '우유' });
  expect(meal('LUNCH').items[0]!.revision).toBe(revision);
  const revert = editFood(id, { ...rice, name: '두유', carbsG: 1, fatG: null });
  expect(meal('LUNCH').items[0]).toMatchObject({ carbsG: 1, fatG: null });
  expect(meal('LUNCH').items[0]!.name).toBe('두유');
  revert();
  expect(meal('LUNCH').items[0]).toMatchObject({ ...rice, name: '우유' });
});

test('안 먹음에 음식을 적으면 먹은 것이 되고, 되돌리면 안 먹음으로 돌아간다', () => {
  const undoSkip = skipMeal(DAY, 'BREAKFAST');
  const undo = recordFoods({ date: DAY, slot: 'BREAKFAST', eatenAt: 5 }, [rice]);
  expect(meal('BREAKFAST').status).toBe('EATEN');
  undoSkip();
  expect(meal('BREAKFAST').status).toBe('EATEN');
  undo();
  expect(meal('BREAKFAST')).toMatchObject({ status: 'SKIPPED', items: [] });
  undoSkip();
  expect(meal('BREAKFAST').status).toBe('NONE');
});

test('늘 거르는 끼니는 하루에 한 번만 채우고, 앱을 열지 않은 날도 채운다', () => {
  applyHabitualSkips('2030-01-01');
  setHabitualSkip('BREAKFAST', true, '2030-01-08');
  expect(meal('BREAKFAST', '2030-01-08').status).toBe('SKIPPED');
  expect(meal('BREAKFAST', '2030-01-07').status).toBe('NONE');

  recordFoods({ date: '2030-01-09', slot: 'BREAKFAST', eatenAt: null }, [rice]);
  applyHabitualSkips(DAY);
  expect(meal('BREAKFAST', '2030-01-09').status).toBe('EATEN');
  expect(meal('BREAKFAST').status).toBe('SKIPPED');

  recordFoods({ date: DAY, slot: 'BREAKFAST', eatenAt: 1 }, [rice]);
  removeFood(meal('BREAKFAST').items[0]!.id);
  applyHabitualSkips(DAY);
  expect(meal('BREAKFAST').status).toBe('NONE');

  setHabitualSkip('LUNCH', true, DAY);
  setHabitualSkip('LUNCH', false, DAY);
  expect(meal('LUNCH').status).toBe('NONE');
  expect(getHabitualSkips()).toEqual({ slots: ['BREAKFAST'], appliedThrough: DAY });
});

test('M13 자주 먹는 메뉴는 많이 기록한 순서이고, 같은 이름은 하나만 둔다', () => {
  saveFood({ ...rice, name: '우유' });
  saveFood(rice);
  recordFoods({ date: DAY, slot: 'LUNCH', eatenAt: null }, [rice]);
  saveFood({ ...rice, kcal: 500 });
  expect(listSavedFoods().map((f) => [f.name, f.kcal])).toEqual([['김밥', 500], ['우유', 480]]);
});

test('M9 사진은 확인해야 기록이 되고, 되돌리면 다시 확인할 사진이 된다', () => {
  const photo = { id: 'p1', date: DAY, slot: 'DINNER' as const, takenAt: 7, confirmedAt: null, foods: null, draft: null, itemIds: null, analysisError: null };
  insertPhotos([photo]);
  expect(meal('DINNER').status).toBe('NONE');
  const undo = confirmPhoto(photo, [{ ...rice, source: 'AI' }], (f) => addFoods({ date: DAY, slot: 'DINNER', eatenAt: 7 }, f));
  expect([listPendingPhotos().length, meal('DINNER').status, meal('DINNER').items[0]?.source]).toEqual([0, 'EATEN', 'AI']);
  undo();
  expect([listPendingPhotos().length, meal('DINNER').status]).toEqual([1, 'NONE']);
});

test('확인하다 만 사진은 고친 목록이 남고, 늦게 온 분석은 뒤에 더한다', () => {
  insertPhotos([{ id: 'p2', date: DAY, slot: 'DINNER', takenAt: 7, confirmedAt: null, foods: null, draft: null, itemIds: null, analysisError: null }]);
  updatePhoto('p2', { draft: [{ ...rice, source: 'MANUAL' }] });
  saveAnalysis('p2', [{ name: '우유', amount: '200g', kcal: 130, proteinG: 6, confidence: 'LOW' }]);
  const photo = getPhoto('p2')!;
  expect(photoFoods(photo).map((f) => [f.name, f.source, !!f.unsure])).toEqual([['김밥', 'MANUAL', false], ['우유', 'AI', true]]);
  const undo = confirmPhoto(photo, photoFoods(photo), (f) => addFoods({ date: DAY, slot: 'DINNER', eatenAt: 7 }, f));
  expect(meal('DINNER').items).toHaveLength(2);
  undo();
  expect(photoFoods(getPhoto('p2')!)).toHaveLength(2);
});

test('M10 확인한 사진은 기록한 음식과 이어지고, 사진을 지워도 음식은 남는다', () => {
  const photo = { id: 'p3', date: DAY, slot: 'DINNER' as const, takenAt: 7, confirmedAt: null, foods: null, draft: null, itemIds: null, analysisError: null };
  const confirm = () => confirmPhoto(photo, [{ ...rice, source: 'MANUAL' }], (f) => addFoods({ date: DAY, slot: 'DINNER', eatenAt: 7 }, f));
  insertPhotos([photo]);
  recordFoods({ date: DAY, slot: 'DINNER', eatenAt: 1 }, [{ ...rice, name: '우유' }]);
  expect(listSavedPhotos(DAY)).toEqual([]);
  const undo = confirm();
  expect(listSavedPhotos(DAY)[0]?.itemIds).toEqual([meal('DINNER').items.find((i) => i.name === '김밥')!.id]);
  undo();
  expect([listSavedPhotos(DAY).length, getPhoto('p3')?.itemIds]).toEqual([0, null]);

  confirm();
  deletePhoto('p3');
  expect(listSavedPhotos(DAY)).toEqual([]);
  expect(meal('DINNER').items.map((i) => i.name)).toEqual(['우유', '김밥']);
});

const totals = (date = DAY) => listDayMeals(date).flatMap((m) => m.items).reduce((sum, i) => sum + (i.kcal ?? 0), 0);

test('지난 끼니를 다시 기록하면 값과 출처가 그대로인 새 줄이 생기고, 지난 기록은 그대로다', () => {
  expect(findLastMeal(DAY, 'BREAKFAST')).toBeNull();
  recordFoods({ date: '2030-01-07', slot: 'BREAKFAST', eatenAt: 1 }, [
    { ...rice, source: 'MANUAL' },
    { ...rice, name: '우유', source: 'AI' },
    { ...rice, name: '귤', kcal: null, source: 'MANUAL' },
  ]);
  skipMeal('2030-01-08', 'BREAKFAST');
  recordFoods({ date: '2030-01-11', slot: 'BREAKFAST', eatenAt: 1 }, [rice]);
  const last = findLastMeal(DAY, 'BREAKFAST')!;
  expect(last.date).toBe('2030-01-07');

  skipMeal(DAY, 'BREAKFAST');
  const undo = recordFoods({ date: DAY, slot: 'BREAKFAST', eatenAt: null }, last.items.map((f) => ({ ...foodValues(f), source: f.source })));
  const copied = meal('BREAKFAST').items;
  expect(copied.map((i) => [i.name, i.kcal, i.source])).toEqual([['김밥', 480, 'MANUAL'], ['우유', 480, 'AI'], ['귤', null, 'MANUAL']]);
  expect(findMeal(DAY, 'BREAKFAST')?.eatenAt).toBeNull();
  editFood(copied[0]!.id, { ...rice, kcal: 1 });
  expect(meal('BREAKFAST', '2030-01-07').items).toEqual(last.items);
  undo();
  expect(meal('BREAKFAST').status).toBe('SKIPPED');
});

test('한 끼니가 두 줄인 날도 음식을 빠짐없이 한 번씩 다시 기록한다', () => {
  recordFoods({ date: '2030-01-09', slot: 'LUNCH', eatenAt: 1 }, [rice]);
  const other = db.insert(schema.nutritionMeal).values({ ...getMeal(meal('LUNCH', '2030-01-09').items[0]!.mealId)!, id: 'other' }).returning().get();
  db.insert(schema.nutritionMealItem).values({ ...meal('LUNCH', '2030-01-09').items[0]!, id: 'milk', mealId: other.id, name: '우유' }).run();
  expect(findLastMeal(DAY, 'LUNCH')?.items.map((i) => i.name).sort()).toEqual(['김밥', '우유']);
});

test('음식을 다른 끼니나 날짜로 옮기고, 되돌리면 두 끼니가 모두 전으로 돌아간다', () => {
  recordFoods({ date: DAY, slot: 'LUNCH', eatenAt: 5 }, [{ ...rice, source: 'AI' }]);
  const item = meal('LUNCH').items[0]!;
  skipMeal(DAY, 'DINNER');

  const undo = moveFood(item.id, { date: DAY, slot: 'DINNER' });
  expect([meal('LUNCH').status, meal('DINNER').status, totals(), findMeal(DAY, 'DINNER')?.eatenAt]).toEqual(['NONE', 'EATEN', 480, 5]);
  const moved = getMealItem(item.id)!;
  expect([foodValues(moved), moved.source, moved.deleted, getMeal(moved.mealId)?.deleted]).toEqual([foodValues(item), 'AI', false, false]);
  undo();
  expect([meal('LUNCH').status, meal('DINNER').status, meal('LUNCH').items.map((i) => i.id)]).toEqual(['EATEN', 'SKIPPED', [item.id]]);

  const undoDate = moveFood(item.id, { date: '2030-01-09', slot: 'LUNCH' });
  expect([totals(), totals('2030-01-09'), findMeal('2030-01-09', 'LUNCH')?.eatenAt]).toEqual([0, 480, null]);
  undoDate();
  expect([totals(), totals('2030-01-09'), meal('LUNCH', '2030-01-09').status]).toEqual([480, 0, 'NONE']);
});

test('늘 거르는 끼니의 마지막 음식을 옮겨도 안 먹음이 저절로 생기지 않는다', () => {
  setHabitualSkip('BREAKFAST', true, DAY);
  recordFoods({ date: DAY, slot: 'BREAKFAST', eatenAt: 1 }, [rice]);
  moveFood(meal('BREAKFAST').items[0]!.id, { date: DAY, slot: 'SNACK' });
  applyHabitualSkips(DAY);
  expect([meal('BREAKFAST').status, meal('SNACK').status]).toEqual(['NONE', 'EATEN']);
});

test('사진의 음식을 모두 옮기면 사진도 따라가고, 일부만 옮기면 남는다', () => {
  const photo = { id: 'p4', date: DAY, slot: 'DINNER' as const, takenAt: 7, confirmedAt: null, foods: null, draft: null, itemIds: null, analysisError: null };
  insertPhotos([photo, { ...photo, id: 'p5', slot: 'SNACK' }]);
  confirmPhoto(photo, [{ ...rice, source: 'AI' }, { ...rice, name: '우유', source: 'AI' }], (f) => addFoods({ date: DAY, slot: 'DINNER', eatenAt: 7 }, f));
  const [a, b] = meal('DINNER').items.map((i) => i.id) as [string, string];
  const place = () => [getPhoto('p4')!.date, getPhoto('p4')!.slot];

  moveFood(a, { date: '2030-01-09', slot: 'SNACK' });
  expect(place()).toEqual([DAY, 'DINNER']);
  const undo = moveFood(b, { date: '2030-01-09', slot: 'SNACK' });
  expect(place()).toEqual(['2030-01-09', 'SNACK']);
  undo();
  expect(place()).toEqual([DAY, 'DINNER']);
  expect(listPendingPhotos().map((p) => p.id)).toEqual(['p5']);
});

test('M8 끼니를 통째로 옮기면 음식의 값과 사진이 그대로 따라가고, 바뀐 끼니와 음식을 서버에 다시 보낸다', () => {
  const photo = { id: 'p6', date: DAY, slot: 'LUNCH' as const, takenAt: 7, confirmedAt: null, foods: null, draft: null, itemIds: null, analysisError: null };
  insertPhotos([photo]);
  confirmPhoto(photo, [{ ...rice, source: 'AI' }], (f) => addFoods({ date: DAY, slot: 'LUNCH', eatenAt: 7 }, f));
  recordFoods({ date: DAY, slot: 'LUNCH', eatenAt: 8 }, [{ ...rice, name: '우유', source: 'AI_EDITED' }]);
  const values = () => (['BREAKFAST', 'LUNCH'] as const).map((s) => meal(s).items.map((i) => [i.id, foodValues(i), i.source]));
  const [, lunch] = values();
  for (const t of [schema.nutritionMeal, schema.nutritionMealItem]) db.update(t).set({ uploadedRevision: sql`revision` }).run();

  const undo = moveMeal({ date: DAY, slot: 'LUNCH' }, { date: DAY, slot: 'BREAKFAST' }, 3);
  expect(values()).toEqual([lunch, []]);
  expect([meal('LUNCH').status, findMeal(DAY, 'BREAKFAST')?.eatenAt, getPhoto('p6')!.slot]).toEqual(['NONE', 3, 'BREAKFAST']);
  const waiting = (t: typeof schema.nutritionMeal | typeof schema.nutritionMealItem) => db.select().from(t).all().filter((r) => r.revision !== r.uploadedRevision).length;
  expect([waiting(schema.nutritionMeal), waiting(schema.nutritionMealItem)]).toEqual([2, 2]);

  undo();
  expect(values()).toEqual([[], lunch]);
  expect([meal('BREAKFAST').status, findMeal(DAY, 'LUNCH')?.eatenAt, getPhoto('p6')!.slot]).toEqual(['NONE', 7, 'LUNCH']);
});

test('이미 음식이 있는 끼니로 옮기면 더하고 시각은 그대로 두며, 되돌리면 옮긴 것만 돌아온다', () => {
  recordFoods({ date: DAY, slot: 'LUNCH', eatenAt: 5 }, [rice]);
  recordFoods({ date: '2030-01-09', slot: 'BREAKFAST', eatenAt: 2 }, [{ ...rice, name: '우유' }]);
  const names = () => meal('BREAKFAST', '2030-01-09').items.map((i) => i.name).sort();
  const undo = moveMeal({ date: DAY, slot: 'LUNCH' }, { date: '2030-01-09', slot: 'BREAKFAST' });
  expect([names(), findMeal('2030-01-09', 'BREAKFAST')?.eatenAt, meal('LUNCH').status]).toEqual([['김밥', '우유'], 2, 'NONE']);
  undo();
  expect([names(), meal('LUNCH').items.map((i) => i.name)]).toEqual([['우유'], ['김밥']]);
});

test('자리를 두고 먹은 시각만 고치거나 비운다', () => {
  recordFoods({ date: DAY, slot: 'LUNCH', eatenAt: 5 }, [rice]);
  const at = { date: DAY, slot: 'LUNCH' as const };
  const undo = moveMeal(at, at, 9);
  expect([findMeal(DAY, 'LUNCH')?.eatenAt, meal('LUNCH').items.length]).toEqual([9, 1]);
  undo();
  expect(findMeal(DAY, 'LUNCH')?.eatenAt).toBe(5);
  moveMeal(at, at, null);
  expect(findMeal(DAY, 'LUNCH')?.eatenAt).toBeNull();
});

test('끼니를 통째로 지우면 기록이 없는 것으로 돌아가고, 되돌리면 모두 돌아온다', () => {
  recordFoods({ date: DAY, slot: 'LUNCH', eatenAt: 5 }, [rice, { ...rice, name: '우유' }]);
  recordFoods({ date: DAY, slot: 'DINNER', eatenAt: 6 }, [rice]);
  const undo = removeMeal({ date: DAY, slot: 'LUNCH' });
  expect([meal('LUNCH').status, meal('LUNCH').items, meal('DINNER').items.length]).toEqual(['NONE', [], 1]);
  undo();
  expect([meal('LUNCH').status, meal('LUNCH').items.map((i) => i.name), findMeal(DAY, 'LUNCH')?.eatenAt]).toEqual(['EATEN', ['김밥', '우유'], 5]);
});
