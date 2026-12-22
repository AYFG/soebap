import { queryOptions } from '@tanstack/react-query';

import { db, schema } from '@/shared/db';

/** 알림 설정. docs/product.md 의 설정 → 알림. 처음에는 모두 켜져 있다. */
export const NOTIFICATION_SETTINGS = ['restEnd', 'restCountdown', 'idleReminder'] as const;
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

export function setNotificationSetting(key: NotificationSetting, on: boolean): void {
  const value = on ? 'on' : 'off';
  db.insert(table).values({ key, value }).onConflictDoUpdate({ target: table.key, set: { value } }).run();
}

export const notificationSettingsQuery = queryOptions({
  queryKey: ['settings', 'notifications'],
  queryFn: () => getNotificationSettings(),
  meta: { tables: ['local_setting'] },
});
