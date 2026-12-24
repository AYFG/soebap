import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { MAIN_SLOTS, MEAL_SLOT_LABELS } from '@/entities/meal';
import { connectionQuery, type Connection } from '@/entities/server-connection';
import {
  habitualSkipsQuery,
  NOTIFICATION_SETTINGS,
  notificationSettingsQuery,
  setNotificationSetting,
  type NotificationSetting,
} from '@/entities/setting';
import { setHabitualSkip } from '@/features/skip-meal';
import { formatBytes, localDate } from '@/shared/lib';
import { measurePhotos } from '@/shared/photos';
import { openNotificationSettings, useNotificationsBlocked } from '@/shared/notifications';
import { Button, Header, Screen, Txt } from '@/shared/ui';

const LABELS: Record<NotificationSetting, string> = {
  restWarning: '휴식 끝 10초 전 소리',
  restEnd: '휴식 끝의 진동과 소리',
  restCountdown: '잠금화면의 남은 시간',
  idleReminder: '운동 종료 확인',
};

const ROW = 'min-h-[64px] flex-row items-center justify-between border-b border-line px-6 active:opacity-60';

function serverState(connection: Connection | null): string {
  if (!connection) return '안 함';
  if (connection.revoked) return '끊김';
  return connection.importStep === 'ASK' ? '확인 필요' : '연결됨';
}

export function SettingsPage() {
  const router = useRouter();
  const { data: settings } = useQuery(notificationSettingsQuery);
  const { data: skips } = useQuery(habitualSkipsQuery);
  const [photos] = useState(measurePhotos);
  const blocked = useNotificationsBlocked();
  const { data: connection } = useQuery(connectionQuery);
  return (
    <Screen>
      <Header title="설정" onBack={() => router.back()} />
      <ScrollView className="flex-1">
        <Pressable accessibilityRole="button" className={ROW} onPress={() => router.push('/routines')}>
          <Txt className="text-lg">루틴</Txt>
        </Pressable>
        <Pressable accessibilityRole="button" className={ROW} onPress={() => router.push('/settings/exercises')}>
          <Txt className="text-lg">종목</Txt>
        </Pressable>
        <Pressable accessibilityRole="button" className={ROW} onPress={() => router.push('/settings/goal')}>
          <Txt className="text-lg">목표</Txt>
        </Pressable>
        <Pressable accessibilityRole="button" className={ROW} onPress={() => router.push('/settings/server')}>
          <Txt className="text-lg">서버 연결</Txt>
          <Txt className="text-lg text-muted">{connection === undefined ? '' : serverState(connection)}</Txt>
        </Pressable>
        <Pressable accessibilityRole="button" className={ROW} onPress={() => router.push('/settings/data')}>
          <Txt className="text-lg">내 데이터</Txt>
        </Pressable>
        <View className="min-h-[64px] justify-center border-b border-line px-6 py-3">
          <Txt className="text-lg">기록 백업</Txt>
          <Txt className="mt-1 text-sm text-muted">
            휴대폰의 구글 백업이 켜져 있으면 기록과 질문 대화가 구글 계정에 백업되고, 새 휴대폰에서 돌아옵니다. 음식 사진과 서버 연결은 빠집니다.
          </Txt>
        </View>
        <View className="min-h-[64px] justify-center border-b border-line px-6 py-3">
          <View className="flex-row items-center justify-between">
            <Txt className="text-lg">음식 사진</Txt>
            <Txt className="text-lg text-muted">{photos.count === 0 ? '없음' : `${photos.count}장 · ${formatBytes(photos.bytes)}`}</Txt>
          </View>
          <Txt className="mt-1 text-sm text-muted">이 휴대폰의 쇠밥 안에만 있습니다. 앱을 지우면 함께 지워집니다.</Txt>
        </View>
        <Txt className="px-6 pt-8 text-muted">늘 거르는 끼니</Txt>
        <Txt className="px-6 pb-3 pt-1 text-sm text-muted">고른 끼니는 매일 &apos;안 먹음&apos;으로 시작합니다. 먹은 날은 그대로 기록하면 바뀝니다.</Txt>
        <View className="flex-row gap-2 border-b border-line px-6 pb-4">
          {MAIN_SLOTS.map((slot) => {
            const on = !!skips?.slots.includes(slot);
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
        <Txt className="px-6 pb-2 pt-8 text-muted">알림</Txt>
        {blocked ? (
          <View className="border-b border-line px-6 pb-4 pt-1">
            <Txt className="text-lg font-semibold">휴대폰에서 쇠밥의 알림이 꺼져 있습니다</Txt>
            <Txt className="mt-1 text-muted">화면이 꺼져 있으면 휴식이 끝나도 진동과 소리가 나지 않습니다.</Txt>
            <Button label="휴대폰 설정 열기" variant="line" className="mt-3" onPress={openNotificationSettings} />
          </View>
        ) : null}
        <Txt className="border-b border-line px-6 pb-3 text-sm text-muted">휴식 소리는 음악과 같은 음량으로 나고, 무음이나 진동 모드에서도 납니다.</Txt>
        {settings
          ? NOTIFICATION_SETTINGS.map((key) => (
              <Pressable
                key={key}
                accessibilityRole="switch"
                accessibilityState={{ checked: settings[key] }}
                className={ROW}
                onPress={() => setNotificationSetting(key, !settings[key])}
              >
                <Txt className="text-lg">{LABELS[key]}</Txt>
                <Txt className={settings[key] ? 'text-lg font-black' : 'text-lg text-muted'}>{settings[key] ? '켬' : '끔'}</Txt>
              </Pressable>
            ))
          : null}
      </ScrollView>
    </Screen>
  );
}
