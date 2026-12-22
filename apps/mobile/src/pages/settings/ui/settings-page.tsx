import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView } from 'react-native';

import {
  NOTIFICATION_SETTINGS,
  notificationSettingsQuery,
  setNotificationSetting,
  type NotificationSetting,
} from '@/entities/setting';
import { Header, Screen, Txt } from '@/shared/ui';

const LABELS: Record<NotificationSetting, string> = {
  restEnd: '휴식 끝의 진동과 소리',
  restCountdown: '잠금화면의 남은 시간',
  idleReminder: '운동 종료 확인',
};

const ROW = 'min-h-[64px] flex-row items-center justify-between border-b border-line px-6 active:opacity-60';

export function SettingsPage() {
  const router = useRouter();
  const { data: settings } = useQuery(notificationSettingsQuery);
  return (
    <Screen>
      <Header title="설정" onBack={() => router.back()} />
      <ScrollView className="flex-1">
        <Pressable accessibilityRole="button" className={ROW} onPress={() => router.push('/routines')}>
          <Txt className="text-lg">루틴</Txt>
        </Pressable>
        <Txt className="px-6 pb-2 pt-8 text-muted">알림</Txt>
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
