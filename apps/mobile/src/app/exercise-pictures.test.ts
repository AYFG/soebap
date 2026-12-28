import { readdirSync } from 'node:fs';

import { beforeAll, beforeEach, expect, test } from 'vitest';

import { createExercise, getExercise, listExercisePictures, listExercises, seedExercises } from '@/entities/exercise';
import { hideExercise, saveExercise } from '@/features/edit-exercise/model/edit-exercise';
import { db, migrateDatabase, schema } from '@/shared/db';

const idOf = (name: string) => listExercises().find((e) => e.name === name)!.id;
const rename = (id: string, name: string) => saveExercise(id, { ...getExercise(id), name });

beforeAll(migrateDatabase);
beforeEach(() => {
  for (const t of [schema.localSetting, schema.workoutExercise]) db.delete(t).run();
  seedExercises();
});

test('기본 종목에는 저마다 다른 그림이 있고, 그림 파일과 남거나 모자라지 않는다', () => {
  const pictures = [...listExercisePictures().values()];
  expect(pictures).toHaveLength(listExercises().length);
  for (const size of ['thumb', 'main']) expect(readdirSync(`assets/exercises/${size}`).sort()).toEqual(pictures.map((p) => `${p}.png`).sort());
});

test('기본 종목은 이름을 몇 번 고치고 되돌려도 그림이 그대로다', () => {
  const id = idOf('벤치프레스');
  const undo = rename(id, '내 벤치');
  expect(listExercisePictures().get(id)).toBe('bench-press');
  rename(id, '평벤치');
  expect(listExercisePictures().get(id)).toBe('bench-press');
  undo();
  expect(listExercisePictures().get(id)).toBe('bench-press');
  // 숨겨도 지금 하는 운동에는 남는다.
  hideExercise(id);
  expect(listExercisePictures().get(id)).toBe('bench-press');
});

test('직접 만든 종목은 이름을 고쳐도 그림이 없고, 기본 종목과 이름만 같고 기구가 다르면 다른 종목이다', () => {
  const own = createExercise({ name: '내 운동', bodyPart: 'CHEST', equipment: 'OTHER' });
  rename(own, '내 운동 2');
  rename(idOf('스쿼트'), '백스쿼트');
  const bodyweight = createExercise({ name: '스쿼트', bodyPart: 'LEGS', equipment: 'BODYWEIGHT' });
  const pictures = listExercisePictures();
  expect([pictures.get(own), pictures.get(bodyweight), pictures.get(idOf('백스쿼트'))]).toEqual([undefined, undefined, 'squat']);
});
