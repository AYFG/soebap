import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { listExercises, seedExercises } from '@/entities/exercise';
import { createRoutine } from '@/entities/routine';
import { getActiveWorkout, listPastSessions } from '@/entities/workout';
import { forgetConnection } from '@/entities/server-connection';
import { ArchiveError, listPending, markUploaded } from '@/entities/sync-record';
import { addPastWorkout } from '@/features/add-past-workout';
import { saveBodyWeight } from '@/features/log-body-weight/model/log-body-weight';
import { startWorkout } from '@/features/start-workout';
import { exportRecords, importRecords, pickRecords } from '@/features/transfer-records';
import { db, insertRow, migrateDatabase, schema as s, SYNC_TABLES, updateRow } from '@/shared/db';

const disk = vi.hoisted(() => ({ name: '', text: '' as string | null, canceled: false }));
vi.mock('@/shared/files', () => ({
  saveToFolder: async (name: string, text: string) => (disk.canceled ? false : (Object.assign(disk, { name, text }), true)),
  shareText: async (name: string, text: string) => void Object.assign(disk, { name, text }),
  pickText: async () => disk.text,
}));

const wipe = () => {
  db.delete(s.localWorkoutState).run();
  db.delete(s.localSetting).run();
  for (const { table } of [...SYNC_TABLES].reverse()) db.delete(table).run();
};
const rows = () => SYNC_TABLES.map(({ table }) => db.select().from(table).orderBy(table.id).all().map(({ uploadedRevision: _, ...r }) => r));
const pull = async () => importRecords((await pickRecords())!);
const total = () => rows().flat().length;

/** 12가지 종류가 모두 있는 기록 */
function fill() {
  seedExercises();
  const routine = createRoutine([listExercises()[0]!.id]);
  addPastWorkout(routine, '2030-01-01');
  startWorkout(routine);
  insertRow(s.workoutCardio, { kind: 'TREADMILL', date: '2030-01-10', durationSeconds: 1800, distanceMeters: 5000, speedLevel: null, incline: 1.5, resistance: null, sessionId: null });
  const mealId = insertRow(s.nutritionMeal, { slot: 'LUNCH', status: 'EATEN', date: '2030-01-10', eatenAt: 1_893_456_000_123, note: null });
  insertRow(s.nutritionMealItem, { mealId, name: '김밥', amount: '1인분', kcal: 480, proteinG: 14.5, carbsG: null, fatG: 0, source: 'MANUAL' });
  insertRow(s.nutritionSavedFood, { name: '김밥', amount: '1인분', kcal: 480, proteinG: 14.5, carbsG: null, fatG: null });
  insertRow(s.bodyGoal, { startDate: '2030-01-10', kcal: 2300 });
  saveBodyWeight('2030-01-10', 72.4, null);
  updateRow(s.nutritionMealItem, db.select().from(s.nutritionMealItem).get()!.id, { deleted: true });
}

beforeAll(migrateDatabase);
beforeEach(async () => {
  wipe();
  await forgetConnection();
  Object.assign(disk, { name: '', text: '', canceled: false });
});

test('내보낸 파일을 새 휴대폰에서 가져오면 지운 것까지 같고, 두 번 가져와도 그대로다', async () => {
  fill();
  const before = rows();
  expect(before.every((r) => r.length > 0)).toBe(true);
  expect(await exportRecords('FOLDER', Date.parse('2030-01-10T12:00:00'))).toBe(true);
  expect(disk.name).toBe('soebap-2030-01-10.json');

  wipe();
  seedExercises();
  expect(await pull()).toBe(before.flat().length);
  expect(rows()).toEqual(before);
  expect(await pull()).toBe(0);
  expect(rows()).toEqual(before);
  // 서버에 없을 수 있으므로 모두 올릴 기록이다.
  expect(listPending({ skipRejected: false })).toHaveLength(before.flat().length);
  expect(getActiveWorkout()).toBeNull();
});

test('기록이 있으면 revision 이 큰 쪽을 남기고, 바뀐 것만 올릴 기록이 된다', async () => {
  const ids = [70, 71, 72].map((kg, i) => insertRow(s.bodyWeight, { date: `2030-01-0${i + 1}`, weightKg: kg, measuredAt: null })) as [string, string, string];
  updateRow(s.bodyWeight, ids[0], { weightKg: 80 });
  await exportRecords('APP');
  const [a] = db.select().from(s.bodyWeight).all().filter((r) => r.id === ids[0]);
  db.delete(s.bodyWeight).run();
  db.insert(s.bodyWeight).values([{ ...a!, revision: 1, weightKg: 70 }, { ...a!, id: ids[1], revision: 5, weightKg: 90, date: '2030-01-02' }]).run();
  const own = insertRow(s.bodyWeight, { date: '2030-02-01', weightKg: 60, measuredAt: null });
  markUploaded(db.select().from(s.bodyWeight).all().map((r) => ({ type: 'body_weight', id: r.id, revision: r.revision })), []);

  expect(await pull()).toBe(2);
  const kg = Object.fromEntries(db.select().from(s.bodyWeight).all().map((r) => [r.id, r.weightKg]));
  expect(kg).toEqual({ [ids[0]]: 80, [ids[1]]: 90, [ids[2]]: 72, [own]: 60 });
  expect(listPending({ skipRejected: false }).map((p) => p.id).sort()).toEqual([ids[0], ids[2]].sort());
});

test('운동하는 중에 가져와도 지금 운동은 그대로고, 파일의 진행 중이던 운동은 지난 기록이 된다', async () => {
  fill();
  await exportRecords('APP');
  wipe();
  seedExercises();
  startWorkout(createRoutine([listExercises()[1]!.id]));
  const active = getActiveWorkout();
  await pull();
  expect(getActiveWorkout()).toEqual(active);
  expect(listPastSessions('2000-01-01', '2100-01-01')).toHaveLength(2);
});

test('빈 앱도 내보내고 가져온다. 폴더를 고르지 않으면 저장했다고 하지 않는다', async () => {
  await exportRecords('FOLDER');
  expect(await pull()).toBe(0);
  disk.canceled = true;
  expect(await exportRecords('FOLDER')).toBe(false);
  disk.text = null;
  expect(await pickRecords()).toBeNull();
});

test('파일에 서버 주소와 토큰이 없다', async () => {
  const { saveConnection } = await import('@/entities/server-connection');
  saveConnection({ url: 'https://soebap.example', token: 'secret-token' });
  fill();
  await exportRecords('APP');
  expect(disk.text).not.toMatch(/soebap\.example|secret-token/);
});

test('망가진 파일과 더 새로운 파일은 까닭을 나눠 알리고 아무것도 바꾸지 않는다', async () => {
  fill();
  await exportRecords('APP');
  const before = rows();
  const file = JSON.parse(disk.text!) as { version: number; records: { type: string; id: string; revision: number; data: Record<string, unknown> }[] };
  const broken = (change: (f: typeof file) => void) => {
    const copy = structuredClone(file);
    change(copy);
    return JSON.stringify(copy);
  };
  const one = (f: typeof file, type: string) => f.records.find((r) => r.type === type)!;
  const cases: [string, 'INVALID' | 'NEWER'][] = [
    ['', 'INVALID'],
    ['[]', 'INVALID'],
    ['{"a":1}', 'INVALID'],
    [disk.text!.slice(0, -20), 'INVALID'],
    [broken((f) => (one(f, 'workout_set').data.weightKg = '60')), 'INVALID'],
    [broken((f) => (one(f, 'workout_set').data.reps = null)), 'INVALID'],
    [broken((f) => (one(f, 'workout_session').data.date = '어제')), 'INVALID'],
    [broken((f) => (one(f, 'workout_exercise').data.bodyPart = 'HEAD')), 'INVALID'],
    [broken((f) => (one(f, 'body_weight').revision = 0)), 'INVALID'],
    [broken((f) => f.records.push(f.records[0]!)), 'INVALID'],
    [broken((f) => (f.version = 2)), 'NEWER'],
    [broken((f) => (one(f, 'body_goal').type = 'body_fat')), 'NEWER'],
    [broken((f) => (one(f, 'body_goal').data.fiberG = 3)), 'NEWER'],
  ];
  for (const [text, reason] of cases) {
    disk.text = text;
    const error = await pickRecords().then(() => null, (e: unknown) => e);
    expect(error, text.slice(0, 40)).toBeInstanceOf(ArchiveError);
    expect((error as ArchiveError).reason).toBe(reason);
  }
  // 값은 맞지만 상위 기록이 없으면 저장하다가 모두 되돌린다.
  disk.text = broken((f) => (f.records = f.records.filter((r) => r.type !== 'workout_session')));
  wipe();
  seedExercises();
  const seeded = total();
  await expect(pull()).rejects.toThrow();
  expect(total()).toBe(seeded);
  expect(before.flat().length).toBeGreaterThan(0);
});
