import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { routinesQuery } from '@/entities/routine';
import { connectionQuery } from '@/entities/server-connection';
import { NOTIFICATION_SETTINGS, notificationSettingsQuery } from '@/entities/setting';
import { activeWorkoutQuery } from '@/entities/workout';
import { startWorkout } from '@/features/start-workout';
import { LAYOUT } from '@/shared/config';
import { openNotificationSettings, requestNotificationPermission, useNotificationsBlocked } from '@/shared/notifications';
import { Button, Header, Screen, Txt } from '@/shared/ui';
import { NextRoutineCard, RoutineChoices } from '@/widgets/next-routine-card';

export function HomePage() {
  const router = useRouter();
  const { data } = useQuery(routinesQuery);
  const { data: active } = useQuery(activeWorkoutQuery);
  const { data: notifications } = useQuery(notificationSettingsQuery);
  const { data: connection } = useQuery(connectionQuery);
  const blocked = useNotificationsBlocked();
  /** 다음 차례가 아닌 루틴을 골랐을 때만. 차례가 바뀌면 버린다. */
  const [picked, setPicked] = useState<{ id: string; nextId: string } | null>(null);
  const [choosing, setChoosing] = useState(false);

  if (!data || active === undefined) return <Screen>{null}</Screen>;

  const routines = data.routines.filter((r) => r.exercises.length > 0);
  const pickedId = picked && picked.nextId === data.nextId && routines.some((r) => r.id === picked.id) ? picked.id : null;
  const activeRoutineId = active?.session.routineId;
  // 진행 중인 운동의 루틴이 없으면 다른 루틴을 하는 것처럼 보이지 않게 비운다.
  const selectedId = active ? (routines.find((r) => r.id === activeRoutineId)?.id ?? null) : (pickedId ?? data.nextId);

  const selected = routines.find((r) => r.id === selectedId);
  const free = () => router.push('/free-workout');

  const start = () => {
    if (!selectedId) return;
    setChoosing(false);
    startWorkout(selectedId);
    router.push('/workout');
    void requestNotificationPermission();
  };

  // 앱에서 알림을 모두 껐으면 알리지 않는다.
  const warnBlocked = blocked && !!notifications && NOTIFICATION_SETTINGS.some((k) => notifications[k]);

  return (
    <Screen>
      <Header
        left={
          <View className="flex-row">
            <Button label="지난 기록" onPress={() => router.push('/history')} />
            {connection && !connection.revoked ? <Button label="질문" onPress={() => router.push('/ask')} /> : null}
          </View>
        }
        right={<Button label="설정" onPress={() => router.push('/settings')} />}
      />
      {selected ? (
        <NextRoutineCard routine={selected} />
      ) : (
        <View className="flex-1 justify-center px-6">
          <Txt className="text-3xl font-black">{!active ? '루틴이 없습니다' : activeRoutineId ? '운동 중' : '자유 운동'}</Txt>
        </View>
      )}
      <View className="px-6">
        {active ? null : (
          <RoutineChoices
            routines={routines}
            selectedId={selectedId}
            open={choosing || !LAYOUT.foldRoutines}
            onOpen={() => setChoosing(true)}
            onSelect={(id) => data.nextId && setPicked({ id, nextId: data.nextId })}
            onFree={LAYOUT.foldRoutines ? free : undefined}
          />
        )}
        {warnBlocked ? (
          <Pressable accessibilityRole="button" className="min-h-[48px] justify-center pb-3 active:opacity-60" onPress={openNotificationSettings}>
            <Txt className="text-muted">
              알림이 꺼져 있어 휴식 끝을 알릴 수 없습니다. <Txt className="font-semibold text-ink">설정 열기</Txt>
            </Txt>
          </Pressable>
        ) : null}
        {active ? (
          <Button label="이어서 하기" variant="solid" onPress={() => router.push('/workout')} />
        ) : selectedId ? (
          <Button label="운동 시작" variant="solid" onPress={start} />
        ) : (
          <Button label="루틴 만들기" variant="solid" onPress={() => router.push('/routines/new')} />
        )}
        <View className="-mx-3 mt-2 flex-row justify-between">
          <Button label="식단" onPress={() => router.push('/meals')} />
          <Button label="체중" onPress={() => router.push('/body-weight')} />
          {active || LAYOUT.foldRoutines ? null : <Button label="자유 운동" onPress={free} />}
          {active ? null : <Button label="유산소" onPress={() => router.push('/cardio')} />}
        </View>
      </View>
    </Screen>
  );
}
