import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { createExercise, findSameName, listExercises, listHiddenExercises, seedExercises } from '@/entities/exercise';
import { createRoutine, getNextRoutineId, listRoutines } from '@/entities/routine';
import { getActiveWorkout, listPastSessions, updateSession } from '@/entities/workout';
import { forgetConnection, saveConnection } from '@/entities/server-connection';
import { ArchiveError, listPending, markUploaded, readArchive } from '@/entities/sync-record';
import { addPastWorkout } from '@/features/add-past-workout';
import { getExerciseHistory } from '@/entities/workout-set';
import { listBodyWeights } from '@/entities/body-weight';
import { getGoal } from '@/entities/goal';
import { listSavedFoods } from '@/entities/meal';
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

test('D3 내보낸 파일을 새 휴대폰에서 가져오면 지운 것까지 같고, 두 번 가져와도 그대로다', async () => {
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

test('D5 망가진 파일과 더 새로운 파일은 까닭을 나눠 알리고 아무것도 바꾸지 않는다', async () => {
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
    ...([
      ['workout_set', 'reps', 8.5],
      ['workout_set', 'reps', -5],
      ['workout_set', 'weightKg', 1000],
      ['workout_set', 'rpe', 6],
      ['workout_exercise', 'incrementKg', 0],
      ['workout_exercise', 'name', '  '],
      ['workout_exercise', 'name', '가'.repeat(101)],
      ['workout_routine_exercise', 'targetSets', 1_000_000_000],
      ['workout_routine_exercise', 'minReps', 13],
      ['workout_routine_exercise', 'exerciseId', 'x'],
      ['workout_session', 'date', '2030-02-31'],
      ['workout_session', 'date', '1899-12-31'],
      ['workout_session', 'startedAt', '2030-02-31T00:00:00.000Z'],
      ['workout_session', 'startedAt', '2030'],
      ['nutrition_meal', 'note', 'x'.repeat(1001)],
      ['nutrition_meal_item', 'amount', 'x'.repeat(51)],
      ['body_goal', 'birthYear', 1899],
    ] as const).map(([type, field, value]): [string, 'INVALID'] => [broken((f) => (one(f, type).data[field] = value)), 'INVALID']),
    [disk.text!.replace(/"weightKg":[\d.]+/, '"weightKg":1e999'), 'INVALID'],
    [broken((f) => (f.version = 2)), 'NEWER'],
    [broken((f) => (one(f, 'body_goal').type = 'body_fat')), 'NEWER'],
    [broken((f) => (one(f, 'body_goal').data.fiberG = 3)), 'NEWER'],
  ];
  for (const [text, reason] of cases) {
    disk.text = text;
    const error = await pickRecords().then(() => null, (e: unknown) => e);
    expect(error, `${cases.findIndex(([c]) => c === text)}`).toBeInstanceOf(ArchiveError);
    expect((error as ArchiveError).reason).toBe(reason);
  }
  // 값은 맞지만 상위 기록이 없으면 묻기 전에 거절하고, 그대로 저장하려 해도 모두 되돌린다.
  disk.text = broken((f) => (f.records = f.records.filter((r) => r.type !== 'workout_session')));
  wipe();
  seedExercises();
  const seeded = total();
  await expect(pickRecords()).rejects.toMatchObject({ reason: 'INVALID' });
  expect(() => importRecords(readArchive(disk.text!))).toThrow();
  expect(total()).toBe(seeded);
  expect(before.flat().length).toBeGreaterThan(0);
});

/** 가져온 뒤 한 번 더 가져와도 그대로인지까지 본다. */
async function pullTwice() {
  await pull();
  const once = rows();
  expect(await pull()).toBe(0);
  expect(rows()).toEqual(once);
}

test('없는 종목을 가리키는 파일은 거절하고, 상위 기록이 이 휴대폰에 있으면 받는다', async () => {
  fill();
  await exportRecords('APP');
  const file = JSON.parse(disk.text!) as { records: { type: string; data: Record<string, unknown> }[] };
  disk.text = JSON.stringify({ ...file, records: file.records.filter((r) => r.type === 'workout_set') });
  expect(await pull()).toBe(0);
  file.records.find((r) => r.type === 'workout_set')!.data.sessionExerciseId = '00000000-0000-7000-8000-000000000000';
  disk.text = JSON.stringify(file);
  await expect(pickRecords()).rejects.toMatchObject({ reason: 'INVALID' });
});

/** 기본 종목 둘의 이름을 바꾼 파일을 만들고, 새로 설치한 상태로 돌아간다. */
async function exportRenamed() {
  seedExercises();
  for (const [from, to] of [['랫풀다운', '가상 풀다운'], ['딥스', '가상 딥스']]) updateRow(s.workoutExercise, findSameName(from!)!.id, { name: to });
  await exportRecords('APP');
  const before = rows();
  wipe();
  seedExercises();
  return before;
}

test('이름을 바꾼 기본 종목을 가져오면 원래 이름의 종목이 남지 않는다', async () => {
  const before = await exportRenamed();
  await pullTwice();
  expect(rows()).toEqual(before);
});

test('원래 이름의 기본 종목도 이 휴대폰에서 쓰거나 고쳤거나 직접 만든 것이면 남긴다', async () => {
  await exportRenamed();
  createRoutine([findSameName('랫풀다운')!.id]);
  updateRow(s.workoutExercise, findSameName('딥스')!.id, { restSeconds: 90 });
  createExercise({ name: '가상 종목', bodyPart: 'BACK', equipment: 'OTHER' });
  await pullTwice();
  expect(listExercises()).toHaveLength(38);
});

test('기본 종목이 다 들어 있지 않은 파일은 이 휴대폰의 기본 종목을 없애지 않는다', async () => {
  createExercise({ name: '가상 종목', bodyPart: 'BACK', equipment: 'OTHER' });
  await exportRecords('APP');
  wipe();
  seedExercises();
  await pullTwice();
  expect(listExercises()).toHaveLength(36);
});

test('서버에 있을 수 있으면 원래 이름의 기본 종목을 지웠다고 적는다', async () => {
  await exportRenamed();
  saveConnection({ url: 'https://soebap.example', token: 't' });
  await pullTwice();
  expect([listExercises().length, db.select().from(s.workoutExercise).all().length]).toEqual([35, 70]);
});

test('D4 이미 기록한 휴대폰에서 가져오면 이름이 같은 종목은 하나가 되고 기록이 이어진다', async () => {
  const bench = () => listExercises().find((e) => e.name === '벤치프레스')!;
  seedExercises();
  addPastWorkout(createRoutine([bench().id]), '2030-01-01');
  await exportRecords('APP');
  const old = bench().id;
  wipe();
  seedExercises();
  addPastWorkout(createRoutine([bench().id]), '2030-01-05');
  markUploaded(rows().flat().map((r) => ({ type: 'workout_session_exercise', id: r.id, revision: r.revision })), []);

  await pullTwice();
  expect(listExercises().filter((e) => e.name === '벤치프레스').map((e) => e.id)).toEqual([old]);
  expect(listExercises()).toHaveLength(35);
  expect([listHiddenExercises(), findSameName(' 벤치프레스 ')!.id]).toEqual([[], old]);
  expect(getExerciseHistory(old, '', '2030-02-01').length).toBeGreaterThan(0);
  expect(new Set(db.select().from(s.workoutSessionExercise).all().map((e) => e.exerciseId))).toEqual(new Set([old]));
  expect(new Set(listRoutines().flatMap((r) => r.exercises.map((e) => e.exerciseId)))).toEqual(new Set([old]));
  // 가리키는 종목을 바꾼 운동도 다시 올린다.
  expect(listPending({ skipRejected: false }).filter((p) => p.type === 'workout_session_exercise')).toHaveLength(2);
});

test('숨긴 종목은 합쳐도 숨긴 채이고, 이 휴대폰에서 쓰고 있으면 꺼내진다. 기구가 다르면 합치지 않는다', async () => {
  const make = (name: string, equipment: 'BARBELL' | 'BODYWEIGHT' = 'BARBELL') => createExercise({ name, bodyPart: 'CHEST', equipment });
  const old = [make('가'), make('나'), make('다')];
  addPastWorkout(createRoutine(old), '2030-01-01');
  for (const id of old.slice(0, 2)) updateRow(s.workoutExercise, id, { deleted: true });
  await exportRecords('APP');
  wipe();
  const own = [make('가'), make('나'), make('다', 'BODYWEIGHT')];
  addPastWorkout(createRoutine(own.slice(1)), '2030-01-02');
  await pullTwice();
  expect(listHiddenExercises().map((e) => e.id)).toEqual([old[0]]);
  expect(listExercises().map((e) => e.id)).toEqual([old[1], old[2], own[2]]);
});

test('자리가 겹친 루틴은 뒤로 옮겨 차례가 모두 돌아온다', async () => {
  seedExercises();
  const [x, y] = listExercises();
  const [a, b] = [createRoutine([x!.id]), createRoutine([y!.id])];
  await exportRecords('APP');
  wipe();
  seedExercises();
  const own = createRoutine([listExercises()[2]!.id]);
  await pullTwice();
  expect(listRoutines().map((r) => [r.id, r.position])).toEqual([[a, 0], [b, 1], [own, 2]]);
  const done = [1, 2, 3, 4].map((day) => {
    const next = getNextRoutineId()!;
    addPastWorkout(next, `2030-01-0${day}`);
    return next;
  });
  expect(done).toEqual([a, b, own, a]);
});

test('같은 날의 체중과 목표, 이름이 같은 메뉴는 나중에 만든 것 하나만 남는다', async () => {
  const write = (kg: number) => {
    saveBodyWeight('2030-01-10', kg, null);
    insertRow(s.bodyGoal, { startDate: '2030-01-10', kcal: kg * 30 });
    insertRow(s.nutritionSavedFood, { name: '김밥', amount: '1인분', kcal: kg, proteinG: null, carbsG: null, fatG: null });
  };
  write(70);
  saveBodyWeight('2030-01-09', 69, null);
  await exportRecords('APP');
  wipe();
  write(72);
  await pullTwice();
  expect(listBodyWeights('2030-01-01', '2030-01-31').map((w) => w.weightKg)).toEqual([69, 72]);
  expect([getGoal('2030-01-10')!.kcal, listSavedFoods().map((f) => f.kcal)]).toEqual([2160, [72]]);
  for (const table of [s.bodyGoal, s.nutritionSavedFood]) expect(db.select().from(table).orderBy(table.id).all().map((r) => r.deleted)).toEqual([true, false]);
  // 화면에 보이는 것을 지우면 다른 값이 다시 나타나지 않는다.
  updateRow(s.bodyWeight, listBodyWeights('2030-01-10', '2030-01-10')[0]!.id, { deleted: true });
  expect(listBodyWeights('2030-01-10', '2030-01-10')).toEqual([]);
});

test('진행 중이던 운동이 끝난 기록으로 들어오면 지난 기록에 보인다', async () => {
  seedExercises();
  startWorkout(createRoutine([listExercises()[0]!.id]));
  const { session } = getActiveWorkout()!;
  const before = SYNC_TABLES.map(({ table }) => db.select().from(table).all());
  updateSession(session.id, { endedAt: session.startedAt! + 1000 });
  await exportRecords('APP');
  wipe();
  SYNC_TABLES.forEach(({ table }, i) => void (before[i]!.length > 0 && db.insert(table).values(before[i] as never).run()));
  db.insert(s.localWorkoutState).values({ sessionId: session.id, lastInputAt: 0 }).run();
  await pull();
  expect(getActiveWorkout()).toBeNull();
  expect(listPastSessions('2000-01-01', '2100-01-01').map((r) => r.id)).toEqual([session.id]);
});

test('새로 연결해 올린 표시가 없어도, 서버에 있을 수 있는 기본 종목은 없애지 않고 지웠다고 적는다', async () => {
  seedExercises();
  await exportRecords('APP');
  wipe();
  seedExercises();
  saveConnection({ url: 'https://soebap.example', token: 't' });
  await pull();
  expect([listExercises().length, db.select().from(s.workoutExercise).all().length, listHiddenExercises()]).toEqual([35, 70, []]);
});
