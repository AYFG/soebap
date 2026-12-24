import { queryOptions } from '@tanstack/react-query';
import { eq } from 'drizzle-orm';

import { db, schema } from '@/shared/db';

type MealSlot = (typeof schema.MEAL_SLOTS)[number];

/** 알림 설정. docs/product.md 의 설정 → 알림. 처음에는 모두 켜져 있다. */
export const NOTIFICATION_SETTINGS = ['restWarning', 'restEnd', 'restCountdown', 'idleReminder'] as const;
export type NotificationSetting = (typeof NOTIFICATION_SETTINGS)[number];
export type NotificationSettings = Record<NotificationSetting, boolean>;

const table = schema.localSetting;

export function getNotificationSettings(): NotificationSettings {
  const off = new Set(
    db
      .select()
      .from(table)
      .all()
      .filter((r) => r.value === 'off')
      .map((r) => r.key),
  );
  return Object.fromEntries(NOTIFICATION_SETTINGS.map((k) => [k, !off.has(k)])) as NotificationSettings;
}

function save(key: string, value: string): void {
  db.insert(table).values({ key, value }).onConflictDoUpdate({ target: table.key, set: { value } }).run();
}

export const setNotificationSetting = (key: NotificationSetting, on: boolean): void => save(key, on ? 'on' : 'off');

export const notificationSettingsQuery = queryOptions({
  queryKey: ['settings', 'notifications'],
  queryFn: () => getNotificationSettings(),
  meta: { tables: ['local_setting'] },
});

/** 늘 거르는 끼니. appliedThrough 는 '안 먹음'을 채운 마지막 날짜다. */
export type HabitualSkips = { slots: MealSlot[]; appliedThrough: string | null };

const HABITUAL_SKIPS = 'habitualSkips';

export function getHabitualSkips(): HabitualSkips {
  const row = db.select().from(table).where(eq(table.key, HABITUAL_SKIPS)).get();
  return row ? (JSON.parse(row.value) as HabitualSkips) : { slots: [], appliedThrough: null };
}

export const saveHabitualSkips = (value: HabitualSkips): void => save(HABITUAL_SKIPS, JSON.stringify(value));

export const habitualSkipsQuery = queryOptions({
  queryKey: ['settings', 'habitual-skips'],
  queryFn: () => getHabitualSkips(),
  meta: { tables: ['local_setting'] },
});
