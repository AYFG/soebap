import notifee, {
  AlarmType,
  AndroidCategory,
  AndroidImportance,
  AndroidVisibility,
  TriggerType,
} from 'react-native-notify-kit';

/** 휴식 알림의 채널은 plugins/with-rest-sounds.js 가 앱을 켤 때 만든다. 라이브러리로는 소리를 음악과 같은 길로 내보낼 수 없다. */
const CHANNEL = {
  countdown: 'rest-remaining',
  restWarning: 'rest-warning',
  restEnd: 'rest-end-sound',
  restEndOpen: 'rest-end-sound-open',
  idle: 'idle-reminder',
  idleOpen: 'idle-reminder-open',
} as const;
const ID = { countdown: 'rest-countdown', restWarning: 'rest-warning', restEnd: 'rest-end', idle: 'idle-reminder' } as const;

/** 휴식이 끝나기 얼마 전에 미리 알리는지 */
export const REST_WARNING_MS = 10_000;

const OPEN_APP = { id: 'default' } as const;
const SMALL_ICON = 'ic_notification';

export async function setupNotifications(): Promise<void> {
  // 눌러서 앱을 여는 것 말고는 할 일이 없지만, 등록하지 않으면 경고가 나온다.
  notifee.onBackgroundEvent(async () => {});
  await notifee.createChannels([
    {
      id: CHANNEL.countdown,
      name: '휴식 남은 시간',
      // LOW 는 무음 알림으로 묶여 잠금화면에 나오지 않는 기기가 있다. 소리와 진동만 뺀다.
      importance: AndroidImportance.DEFAULT,
      vibration: false,
      visibility: AndroidVisibility.PUBLIC,
    },
    {
      id: CHANNEL.idle,
      name: '운동 종료 확인',
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      sound: 'default',
    },
    // 앱을 보고 있을 때는 소리와 진동만 낸다. HIGH 가 아니면 화면 위를 덮지 않는다.
    {
      id: CHANNEL.idleOpen,
      name: '운동 종료 확인 (앱을 보고 있을 때)',
      importance: AndroidImportance.DEFAULT,
      visibility: AndroidVisibility.PUBLIC,
      sound: 'default',
    },
  ]);
}

export async function requestNotificationPermission(): Promise<void> {
  await notifee.requestPermission();
}

/** 앱이 꺼져 있거나 절전 중이어도 제때 울리도록 시스템 알람으로 예약한다. */
const alarmAt = (timestamp: number, type: AlarmType) =>
  ({ type: TriggerType.TIMESTAMP, timestamp, alarmManager: { type } }) as const;

/** 잠금화면에서 남은 시간이 줄어드는 알림. 시스템이 시간을 그리므로 앱이 꺼져도 움직인다. */
export async function showRestCountdown(endsAt: number, next: string): Promise<void> {
  await notifee.displayNotification({
    id: ID.countdown,
    title: '휴식',
    body: next,
    android: {
      channelId: CHANNEL.countdown,
      smallIcon: SMALL_ICON,
      category: AndroidCategory.PROGRESS,
      visibility: AndroidVisibility.PUBLIC,
      ongoing: true,
      autoCancel: false,
      onlyAlertOnce: true,
      showTimestamp: true,
      showChronometer: true,
      chronometerDirection: 'down',
      timestamp: endsAt,
      timeoutAfter: Math.max(1, endsAt - Date.now()),
      pressAction: OPEN_APP,
    },
  });
}

export async function scheduleRestWarning(endsAt: number, next: string): Promise<void> {
  await notifee.createTriggerNotification(
    {
      id: ID.restWarning,
      title: `휴식 ${REST_WARNING_MS / 1000}초 남음`,
      body: next,
      android: {
        channelId: CHANNEL.restWarning,
        smallIcon: SMALL_ICON,
        category: AndroidCategory.ALARM,
        visibility: AndroidVisibility.PUBLIC,
        autoCancel: true,
        timeoutAfter: REST_WARNING_MS,
        pressAction: OPEN_APP,
      },
    },
    alarmAt(endsAt - REST_WARNING_MS, AlarmType.SET_ALARM_CLOCK),
  );
}

export async function scheduleRestEnd(endsAt: number, next: string, appOpen: boolean): Promise<void> {
  await notifee.createTriggerNotification(
    {
      id: ID.restEnd,
      title: '휴식 끝',
      body: next,
      android: {
        channelId: appOpen ? CHANNEL.restEndOpen : CHANNEL.restEnd,
        smallIcon: SMALL_ICON,
        category: AndroidCategory.ALARM,
        visibility: AndroidVisibility.PUBLIC,
        autoCancel: true,
        timeoutAfter: 60_000,
        pressAction: OPEN_APP,
      },
    },
    // 절전 중에 9분에 한 번만 울리는 제한을 받지 않는 종류
    alarmAt(endsAt, AlarmType.SET_ALARM_CLOCK),
  );
}

export async function scheduleIdleReminder(at: number, appOpen: boolean): Promise<void> {
  await notifee.createTriggerNotification(
    {
      id: ID.idle,
      title: '운동이 끝나지 않았습니다',
      body: '30분 동안 입력이 없습니다. 이어서 하거나 운동을 끝내세요.',
      android: {
        channelId: appOpen ? CHANNEL.idleOpen : CHANNEL.idle,
        smallIcon: SMALL_ICON,
        visibility: AndroidVisibility.PUBLIC,
        autoCancel: true,
        pressAction: OPEN_APP,
      },
    },
    alarmAt(at, AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE),
  );
}

export const cancelRestCountdown = () => notifee.cancelNotification(ID.countdown);
export const cancelRestWarning = () => notifee.cancelNotification(ID.restWarning);
export const cancelRestEnd = () => notifee.cancelNotification(ID.restEnd);
export const cancelIdleReminder = () => notifee.cancelNotification(ID.idle);

export { openNotificationSettings, useNotificationsBlocked } from './use-blocked';
