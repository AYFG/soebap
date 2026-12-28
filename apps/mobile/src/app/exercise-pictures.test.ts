import { readdirSync, readFileSync } from 'node:fs';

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

test('기본 종목에는 저마다 다른 그림이 있다', () => {
  expect(new Set(listExercisePictures().values()).size).toBe(35);
  expect(listExercises()).toHaveLength(35);
});

test('목록과 순서 화면의 그림은 파일과 남거나 모자라지 않는다', () => {
  for (const [size, widget] of [['thumb', 'exercise-picker'], ['main', 'exercise-order']]) {
    const used = [...readFileSync(`src/widgets/${widget}/ui/pictures.ts`, 'utf8').matchAll(/^ {2}'?([\w-]+)'?: require\('.*\/(\w+)\/([\w-]+)\.png'\),$/gm)];
    expect(used.every(([, key, folder, file]) => key === file && folder === size)).toBe(true);
    expect(used.map((m) => `${m[3]}.png`).sort()).toEqual(readdirSync(`assets/exercises/${size}`).sort());
  }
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

const own = (name: string, over = {}) => createExercise({ name, bodyPart: 'CHEST', equipment: 'OTHER', ...over });

test('직접 만든 종목도 이름이 같으면 그림이 나오고, 공백과 대소문자는 따지지 않는다', () => {
  const ids = [own('머신 플라이'), own('바벨 jm벤치프레스'), own('벤치 프레스', { equipment: 'BARBELL' }), own('할로우 바디(초)'), own('내 운동')];
  const pictures = listExercisePictures();
  expect(ids.map((id) => pictures.get(id))).toEqual(['machine-fly', 'barbell-jm-press', 'bench-press', 'hollow-body', undefined]);
});

test('따로 그리지 않은 종목은 다른 그림을 함께 쓰고, 이름을 고쳐도 어느 자세인지 적어 둔다', () => {
  const id = own('프론트 로우');
  expect(listExercisePictures().get(id)).toBe('machine-seated-row');
  rename(id, '내 로우');
  expect(listExercisePictures().get(id)).toBe('machine-seated-row');
  // 빌려 쓴 그림이 아니라 자세를 적어야 나중에 그림을 새로 그렸을 때 따라 바뀐다.
  expect(db.select().from(schema.localSetting).all().map((r) => r.value)).toEqual(['front-row']);
});

test('이름을 고치면 새 이름의 그림을 쓰고, 새 이름에 그림이 없으면 바로 앞의 그림을 쓴다', () => {
  const id = own('내 운동');
  const names = ['내 운동 2', '머신 플라이', '케이블 로우 플라이', '내 플라이'];
  expect(names.map((name) => (rename(id, name), listExercisePictures().get(id)))).toEqual([undefined, 'machine-fly', 'cable-low-fly', 'cable-low-fly']);
});
