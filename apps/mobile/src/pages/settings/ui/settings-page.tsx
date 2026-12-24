import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { goalQuery } from '@/entities/goal';
import { MAIN_SLOTS, MEAL_SLOT_LABELS } from '@/entities/meal';
import { connectionQuery, connectionState } from '@/entities/server-connection';
import {
  habitualSkipsQuery,
  NOTIFICATION_SETTINGS,
  notificationSettingsQuery,
  setNotificationSetting,
  type NotificationSetting,
  type NotificationSettings,
} from '@/entities/setting';
import { setHabitualSkip } from '@/features/skip-meal';
import { formatVolume, localDate, useToday } from '@/shared/lib';
import { openNotificationSettings, useNotificationsBlocked } from '@/shared/notifications';
import { Button, FoldRow, Header, Screen, Txt } from '@/shared/ui';

const LABELS: Record<NotificationSetting, string> = {
  restWarning: '휴식 끝 10초 전 소리',
  restEnd: '휴식 끝의 진동과 소리',
  restCountdown: '잠금화면의 남은 시간',
  idleReminder: '운동 종료 확인',
};

const ROW = 'min-h-[64px] flex-row items-center justify-between border-b border-line px-6 active:opacity-60';

function notificationState(settings: NotificationSettings): string {
  const on = NOTIFICATION_SETTINGS.filter((key) => settings[key]).length;
  return on === 0 ? '끔' : on === NOTIFICATION_SETTINGS.length ? '켬' : '일부 켬';
}

export function SettingsPage() {
  const router = useRouter();
  const { today } = useToday();
  const { data: goal } = useQuery(goalQuery(today));
  const { data: settings } = useQuery(notificationSettingsQuery);
  const { data: skips } = useQuery(habitualSkipsQuery);
  const blocked = useNotificationsBlocked();
  const { data: connection } = useQuery(connectionQuery);
  const [open, setOpen] = useState({ skips: false, notifications: false });
  const skipped = MAIN_SLOTS.filter((slot) => skips?.slots.includes(slot));
  return (
    <Screen>
      <Header title="설정" onBack={() => router.back()} />
      <ScrollView className="flex-1">
        <Pressable accessibilityRole="button" className={ROW} onPress={() => router.push('/routines')}>
          <Txt className="text-lg">루틴과 종목</Txt>
        </Pressable>
        <Pressable accessibilityRole="button" className={ROW} onPress={() => router.push('/settings/goal')}>
          <Txt className="text-lg">목표</Txt>
          <Txt className="text-lg text-muted">{goal === undefined ? '' : goal ? `${formatVolume(goal.kcal)}kcal` : '없음'}</Txt>
        </Pressable>
        <FoldRow
          label="늘 거르는 끼니"
          value={!skips ? '' : skipped.map((slot) => MEAL_SLOT_LABELS[slot]).join(', ') || '없음'}
          open={open.skips}
          onToggle={() => setOpen({ ...open, skips: !open.skips })}
          className="px-6"
        >
          <View className="border-b border-line px-6 py-4">
            <Txt className="pb-3 text-sm text-muted">고른 끼니는 매일 &apos;안 먹음&apos;으로 시작합니다. 먹은 날은 그대로 기록하면 바뀝니다.</Txt>
            <View className="flex-row gap-2">
              {MAIN_SLOTS.map((slot) => {
                const on = skipped.includes(slot);
                return (
                  <Button
                    key={slot}
                    label={MEAL_SLOT_LABELS[slot]}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: on }}
                    variant="line"
                    selected={on}
                    className="flex-1"
                    onPress={() => setHabitualSkip(slot, !on, localDate(Date.now()))}
                  />
                );
              })}
            </View>
          </View>
        </FoldRow>
        <FoldRow
          label="알림"
          value={!settings ? '' : blocked ? '휴대폰에서 꺼짐' : notificationState(settings)}
          open={open.notifications}
          onToggle={() => setOpen({ ...open, notifications: !open.notifications })}
          className="px-6"
        >
          {blocked ? (
            <View className="border-b border-line px-6 py-4">
              <Txt className="text-lg font-semibold">휴대폰에서 쇠밥의 알림이 꺼져 있습니다</Txt>
              <Txt className="mt-1 text-muted">화면이 꺼져 있으면 휴식이 끝나도 진동과 소리가 나지 않습니다.</Txt>
              <Button label="휴대폰 설정 열기" variant="line" className="mt-3" onPress={openNotificationSettings} />
            </View>
          ) : null}
          {settings
            ? NOTIFICATION_SETTINGS.map((key) => (
                <Pressable
                  key={key}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: settings[key] }}
                  className={`${ROW} pl-12`}
                  onPress={() => setNotificationSetting(key, !settings[key])}
                >
                  <Txt>{LABELS[key]}</Txt>
                  <Txt className={settings[key] ? 'font-black' : 'text-muted'}>{settings[key] ? '켬' : '끔'}</Txt>
                </Pressable>
              ))
            : null}
        </FoldRow>
        <Pressable accessibilityRole="button" className={ROW} onPress={() => router.push('/settings/data')}>
          <Txt className="text-lg">내 데이터</Txt>
          <Txt className="text-lg text-muted">{connection === undefined ? '' : connection ? `서버 ${connectionState(connection)}` : '서버 연결 안 함'}</Txt>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}
