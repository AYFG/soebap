import { closeSession, getActiveWorkout, isAbandoned, lastCompletedSet } from '@/entities/workout';

export type FinishResult = { sessionId: string; kept: boolean };

export function finishWorkout(now = Date.now()): FinishResult | null {
  const active = getActiveWorkout();
  return active && { sessionId: active.session.id, kept: closeSession(active, now) };
}

/** 오래 입력이 없던 운동을 마지막 세트를 완료한 시각으로 끝낸다. 앱을 열 때와 켜 둔 동안 확인한다. */
export function finishAbandonedWorkout(now = Date.now()): FinishResult | null {
  const active = getActiveWorkout();
  if (!active || !isAbandoned(active.state.lastInputAt, now)) return null;
  const endedAt = lastCompletedSet(active.exercises)?.completedAt ?? now;
  return { sessionId: active.session.id, kept: closeSession(active, endedAt, true) };
}
