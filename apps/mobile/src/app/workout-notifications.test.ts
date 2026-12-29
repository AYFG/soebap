// @vitest-environment happy-dom
import { QueryClientProvider } from '@tanstack/react-query';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { AppState } from 'react-native';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { listExercises, seedExercises, updateExercise } from '@/entities/exercise';
import { setNotificationSetting } from '@/entities/setting';
import { currentExercise, getActiveWorkout, IDLE_FINISH_MS, IDLE_REMIND_MS } from '@/entities/workout';
import { completeSet, undoSet } from '@/features/complete-set';
import { adjustRestTimer, endRest } from '@/features/control-rest-timer';
import { finishAbandonedWorkout, finishWorkout } from '@/features/finish-workout';
import { startFreeWorkout } from '@/features/start-workout';
import { db, migrateDatabase, queryClient, schema } from '@/shared/db';

import { useWorkoutNotifications } from './model/use-workout-notifications';

/** 휴대폰의 시스템이 들고 있는 것. 앱이 꺼져도 남는다. 네이티브처럼 'end' 와 'endOpen' 은 한 자리를 쓴다. */
const phone = vi.hoisted(() => {
  type Alarm = { kind: string; at: number; title: string; body: string };
  const alarms = new Map<string, Alarm>();
  const slot = (kind: string) => (kind === 'warning' ? 'warning' : 'end');
  return {
    alarms,
    countdown: null as null | { endsAt: number; next: string },
    idle: null as null | { at: number; channel: string },
    /** 예약하거나 지운 횟수 */
    calls: 0,
    native: {
      setup() {},
      preview: async () => 'played',
      schedule(kind: string, at: number, title: string, body: string) {
        phone.calls++;
        alarms.set(slot(kind), { kind, at, title, body });
      },
      cancel(kinds: string[]) {
        phone.calls++;
        for (const kind of kinds) alarms.delete(slot(kind));
      },
    },
  };
});

vi.mock('expo', () => ({ requireNativeModule: () => phone.native }));
vi.mock('react-native-notify-kit', () => ({
  default: {
    displayNotification: async (n: { body: string; android: { timestamp: number } }) => {
      phone.countdown = { endsAt: n.android.timestamp, next: n.body };
    },
    createTriggerNotification: async (n: { android: { channelId: string } }, trigger: { timestamp: number }) => {
      phone.idle = { at: trigger.timestamp, channel: n.android.channelId };
    },
    cancelNotification: async (id: string) => {
      if (id === 'rest-countdown') phone.countdown = null;
      if (id === 'idle-reminder') phone.idle = null;
    },
  },
  AlarmType: {}, AndroidCategory: {}, AndroidImportance: {}, AndroidVisibility: {}, TriggerType: {}, AuthorizationStatus: {},
}));
// 화면 부품은 Node 에서 불러올 수 없으므로 값만 쓴다.
vi.mock('@/features/edit-set', () => import('@/features/edit-set/model/draft'));
vi.mock('@/widgets/exercise-card', () => import('@/widgets/exercise-card/model/plan-set'));

const T0 = new Date(2030, 0, 1, 19).getTime();
const REST_MS = 120_000;

let root: Root | null = null;
let setAppState: (state: string) => void = () => {};

/** 기록이 바뀐 것을 화면이 알아채고 알림을 맞출 때까지 */
const settle = () =>
  act(async () => {
    await queryClient.invalidateQueries();
    // 읽은 값은 다음 타이머에서 화면에 닿는다.
    await new Promise((done) => setTimeout(done, 5));
  });

async function openApp() {
  Object.assign(AppState, { currentState: 'active' });
  vi.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, f: (s: string) => void) => {
    setAppState = f;
    return { remove() {} };
  }) as never);
  const Notifications = () => {
    useWorkoutNotifications();
    return null;
  };
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(createElement(QueryClientProvider, { client: queryClient }, createElement(Notifications))));
  await settle();
}

/** 앱의 프로세스가 사라진다. 시스템에 맡긴 알람은 남는다. */
async function killApp() {
  await act(async () => root?.unmount());
  root = null;
  queryClient.clear();
}

const moveTo = (state: 'active' | 'background') => act(async () => setAppState(state));

async function does(at: number, action: () => unknown) {
  vi.setSystemTime(at);
  action();
  await settle();
}

const lift = () =>
  completeSet({ sessionExerciseId: currentExercise(getActiveWorkout()!.exercises)!.id, weightKg: 60, reps: 10, isWarmup: false, rpe: 8 });

/** 운동을 시작하고 첫 세트를 완료해 T0 부터 2분을 쉰다. */
async function rest() {
  await openApp();
  await does(T0 - 60_000, () => startFreeWorkout([bench()], Date.now()));
  await does(T0, lift);
}

const bench = () => listExercises().find((e) => e.name === '벤치프레스')!.id;
const alarm = (kind: 'warning' | 'end') => phone.alarms.get(kind) ?? null;

beforeAll(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  await migrateDatabase();
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
  for (const t of [schema.localWorkoutState, schema.localSetting, schema.workoutSet, schema.workoutSessionExercise, schema.workoutSession, schema.workoutExercise]) {
    db.delete(t).run();
  }
  seedExercises();
  updateExercise(bench(), { restSeconds: REST_MS / 1000 });
  phone.alarms.clear();
  Object.assign(phone, { countdown: null, idle: null, calls: 0 });
});
afterEach(async () => {
  await killApp();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('T3 휴식을 시작하면 10초 전과 끝을 제시각에 예약하고, 다음 세트를 적는다', async () => {
  await rest();
  const next = '벤치프레스 · 60kg × 10';
  expect(alarm('warning')).toEqual({ kind: 'warning', at: T0 + REST_MS - 10_000, title: '휴식 10초 남음', body: next });
  expect(alarm('end')).toEqual({ kind: 'endOpen', at: T0 + REST_MS, title: '휴식 끝', body: next });
  expect(phone.countdown).toEqual({ endsAt: T0 + REST_MS, next });
});

test('T5 앱을 떠나면 화면을 덮는 휴식 끝 알림으로, 돌아오면 덮지 않는 것으로 바꾼다', async () => {
  await rest();
  await moveTo('background');
  expect(alarm('end')).toMatchObject({ kind: 'end', at: T0 + REST_MS });
  expect(alarm('warning')).toMatchObject({ at: T0 + REST_MS - 10_000 });
  await moveTo('active');
  expect(alarm('end')).toMatchObject({ kind: 'endOpen', at: T0 + REST_MS });
});

test('T8 휴식 시간을 바꾸면 두 알림을 옮기고, 10초 안으로 줄이면 끝날 때만 알린다', async () => {
  await rest();
  await does(T0 + 1000, () => adjustRestTimer(15));
  expect([alarm('warning')?.at, alarm('end')?.at]).toEqual([T0 + REST_MS + 5000, T0 + REST_MS + 15_000]);
  // 24초 남았을 때 15초를 줄이면 9초가 남는다.
  await does(T0 + REST_MS - 9000, () => adjustRestTimer(-15));
  expect([alarm('warning'), alarm('end')?.at]).toEqual([null, T0 + REST_MS]);
  expect(phone.countdown?.endsAt).toBe(T0 + REST_MS);
});

// 버그: 남은 시간보다 크게 줄이면 휴식은 바로 끝나는데, 이미 지난 휴식으로 보고 예전 알람을 지우지 않는다. 고치면 test 로 바꾼다.
test.fails('남은 시간보다 크게 줄여 휴식이 끝나면 예전 시각의 알림이 울리지 않는다', async () => {
  await rest();
  await does(T0 + REST_MS - 12_000, () => adjustRestTimer(-15));
  expect(phone.alarms.size).toBe(0);
});

test.each([
  ['휴식을 건너뛰면', () => endRest()],
  ['방금 세트를 되돌리면', () => undoSet()],
  ['운동을 끝내면', () => finishWorkout()],
])('%s 휴식 알림을 모두 지운다', async (_, action) => {
  await rest();
  await does(T0 + 30_000, action);
  expect([phone.alarms.size, phone.countdown]).toEqual([0, null]);
});

test('마지막 세트로 운동이 끝나면 운동 종료 확인까지 지운다', async () => {
  await rest();
  await does(T0 + REST_MS + 1000, lift);
  expect(alarm('end')?.at).toBe(T0 + 2 * REST_MS + 1000);
  expect(phone.idle).not.toBeNull();
  await does(T0 + REST_MS + 60_000, lift);
  expect(getActiveWorkout()).toBeNull();
  expect([phone.alarms.size, phone.countdown, phone.idle]).toEqual([0, null, null]);
});

test('휴식이 끝난 뒤 다음 세트를 완료하면 새 휴식으로 다시 예약한다', async () => {
  await rest();
  const done = T0 + REST_MS + 40_000;
  await does(done, lift);
  expect([alarm('warning')?.at, alarm('end')?.at]).toEqual([done + REST_MS - 10_000, done + REST_MS]);
});

test('방금 울린 휴식 끝 알림은 앱으로 돌아와도 지우지 않는다', async () => {
  await rest();
  await moveTo('background');
  const { calls } = phone;
  vi.setSystemTime(T0 + REST_MS + 1000);
  await moveTo('active');
  await settle();
  expect(phone.calls).toBe(calls);
});

test('T4 앱이 다시 켜지면 저장된 시각으로 휴식 알림을 되살린다', async () => {
  await rest();
  await killApp();
  // 강제 종료나 휴대폰 재시작으로 시스템의 알람까지 사라진 경우
  phone.alarms.clear();
  vi.setSystemTime(T0 + 30_000);
  await openApp();
  expect([alarm('warning')?.at, alarm('end')?.at]).toEqual([T0 + REST_MS - 10_000, T0 + REST_MS]);
});

test('다시 켰을 때 휴식이 이미 끝났으면 새로 예약하지 않는다', async () => {
  await rest();
  await killApp();
  phone.alarms.clear();
  vi.setSystemTime(T0 + REST_MS + 5000);
  await openApp();
  expect(phone.alarms.size).toBe(0);
});

test('꺼져 있는 동안 운동이 없어졌으면 다시 켤 때 남은 알람을 지운다', async () => {
  await rest();
  await killApp();
  finishWorkout();
  await openApp();
  expect([phone.alarms.size, phone.countdown, phone.idle]).toEqual([0, null, null]);
});

test('T11 설정에서 끈 휴식 알림만 예약하지 않고, 쉬는 중에 끄면 바로 지운다', async () => {
  setNotificationSetting('restWarning', false);
  await rest();
  expect([alarm('warning'), alarm('end')?.at]).toEqual([null, T0 + REST_MS]);
  await does(T0 + 1000, () => setNotificationSetting('restEnd', false));
  expect([phone.alarms.size, phone.countdown?.endsAt]).toEqual([0, T0 + REST_MS]);
  await does(T0 + 2000, () => {
    setNotificationSetting('restWarning', true);
    setNotificationSetting('restCountdown', false);
  });
  expect([alarm('warning')?.at, alarm('end'), phone.countdown]).toEqual([T0 + REST_MS - 10_000, null, null]);
});

test('T9 마지막 입력에서 30분 뒤로 운동 종료 확인을 예약하고, 입력할 때마다 미룬다', async () => {
  await rest();
  expect(phone.idle).toEqual({ at: T0 + IDLE_REMIND_MS, channel: 'idle-reminder-open' });
  await does(T0 + 10_000, () => endRest());
  await moveTo('background');
  expect(phone.idle).toEqual({ at: T0 + 10_000 + IDLE_REMIND_MS, channel: 'idle-reminder' });
  await does(T0 + 10_000 + IDLE_FINISH_MS, () => finishAbandonedWorkout());
  expect(phone.idle).toBeNull();
});
