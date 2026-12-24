import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { notificationSettingsQuery } from '@/entities/setting';
import { activeWorkoutQuery, IDLE_REMIND_MS } from '@/entities/workout';
import { getExerciseHistory } from '@/entities/workout-set';
import { useSetDraft } from '@/features/edit-set';
import {
  cancelIdleReminder,
  cancelRestCountdown,
  cancelRestEnd,
  cancelRestWarning,
  REST_WARNING_MS,
  scheduleIdleReminder,
  scheduleRestEnd,
  scheduleRestWarning,
  showRestCountdown,
} from '@/shared/notifications';
import { describeNext } from '@/widgets/exercise-card';

const report = (error: unknown) => console.warn('알림을 예약하지 못했습니다', error);

/** 앱을 보고 있는지. 화면이 꺼지거나 다른 앱으로 가면 false */
function useAppOpen(): boolean {
  const [open, setOpen] = useState(() => AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setOpen(state === 'active'));
    return () => sub.remove();
  }, []);
  return open;
}

/** 진행 중인 운동이 바뀔 때마다 알림과 시스템 알람을 저장된 시각에 맞춘다. */
export function useWorkoutNotifications(): void {
  const { data: active } = useQuery(activeWorkoutQuery);
  const { data: settings } = useQuery(notificationSettingsQuery);
  const drafts = useSetDraft((s) => s.drafts);
  // 앱을 보고 있으면 화면을 덮지 않는 알림으로, 떠나면 덮는 알림으로 다시 예약한다.
  const appOpen = useAppOpen();
  const loaded = active !== undefined && settings !== undefined;

  const restEndsAt = active?.state.restEndsAt ?? null;
  const next = active && restEndsAt ? (describeNext(active, (e) => getExerciseHistory(e.exerciseId, active.session.id), drafts) ?? '남은 종목 없음') : '';
  const remindAt = active ? active.state.lastInputAt + IDLE_REMIND_MS : null;

  useEffect(() => {
    if (!loaded) return;
    // 이미 지난 휴식은 건드리지 않는다. 방금 울린 알림을 지우지 않기 위해서다.
    if (restEndsAt !== null && restEndsAt <= Date.now()) return;
    const show = restEndsAt !== null && settings.restCountdown;
    (show ? showRestCountdown(restEndsAt, next) : cancelRestCountdown()).catch(report);
  }, [loaded, restEndsAt, next, settings?.restCountdown]);

  useEffect(() => {
    if (!loaded) return;
    if (restEndsAt !== null && restEndsAt <= Date.now()) return;
    // 이미 10초 안으로 들어왔으면 끝날 때만 알린다.
    const schedule = restEndsAt !== null && restEndsAt - REST_WARNING_MS > Date.now() && settings.restWarning;
    (schedule ? scheduleRestWarning(restEndsAt, next) : cancelRestWarning()).catch(report);
  }, [loaded, restEndsAt, next, settings?.restWarning]);

  useEffect(() => {
    if (!loaded) return;
    if (restEndsAt !== null && restEndsAt <= Date.now()) return;
    const schedule = restEndsAt !== null && settings.restEnd;
    (schedule ? scheduleRestEnd(restEndsAt, next, appOpen) : cancelRestEnd()).catch(report);
  }, [loaded, restEndsAt, next, appOpen, settings?.restEnd]);

  useEffect(() => {
    if (!loaded) return;
    const schedule = remindAt !== null && remindAt > Date.now() && settings.idleReminder;
    (schedule ? scheduleIdleReminder(remindAt, appOpen) : cancelIdleReminder()).catch(report);
  }, [loaded, remindAt, appOpen, settings?.idleReminder]);
}
