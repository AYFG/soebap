import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { notificationSettingsQuery } from '@/entities/setting';
import { activeWorkoutQuery, IDLE_REMIND_MS } from '@/entities/workout';
import { getExerciseHistory } from '@/entities/workout-set';
import { useSetDraft } from '@/features/edit-set';
import {
  cancelIdleReminder,
  cancelRestCountdown,
  cancelRestEnd,
  scheduleIdleReminder,
  scheduleRestEnd,
  showRestCountdown,
} from '@/shared/notifications';
import { describeNext } from '@/widgets/exercise-card';

const report = (error: unknown) => console.warn('알림을 예약하지 못했습니다', error);

/** 진행 중인 운동이 바뀔 때마다 알림과 시스템 알람을 저장된 시각에 맞춘다. */
export function useWorkoutNotifications(): void {
  const { data: active } = useQuery(activeWorkoutQuery);
  const { data: settings } = useQuery(notificationSettingsQuery);
  const drafts = useSetDraft((s) => s.drafts);
  const loaded = active !== undefined && settings !== undefined;

  const restEndsAt = active?.state.restEndsAt ?? null;
  const next = active && restEndsAt ? (describeNext(active, (e) => getExerciseHistory(e.exerciseId, active.session.id), drafts) ?? '') : '';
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
    const schedule = restEndsAt !== null && settings.restEnd;
    (schedule ? scheduleRestEnd(restEndsAt, next) : cancelRestEnd()).catch(report);
  }, [loaded, restEndsAt, next, settings?.restEnd]);

  useEffect(() => {
    if (!loaded) return;
    const schedule = remindAt !== null && remindAt > Date.now() && settings.idleReminder;
    (schedule ? scheduleIdleReminder(remindAt) : cancelIdleReminder()).catch(report);
  }, [loaded, remindAt, settings?.idleReminder]);
}
