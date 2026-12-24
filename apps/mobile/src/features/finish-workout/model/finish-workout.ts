import { unlinkCardio } from '@/entities/cardio';
import { closeSession, getActiveWorkout, isAbandoned, lastCompletedSet, reopenSession, type ActiveWorkout } from '@/entities/workout';
import { transact } from '@/shared/db';

export type FinishResult = {
  sessionId: string;
  /** 한 세트도 하지 않아 지웠으면 false */
  kept: boolean;
  undo: () => boolean;
};

function close(active: ActiveWorkout, endedAt: number, autoEnded: boolean): FinishResult {
  const { id } = active.session;
  // 유산소만 하고 끝냈으면 운동은 지워도 유산소는 따로 기록한 것으로 남긴다.
  const [kept, relink] = transact(() => {
    const closed = closeSession(active, endedAt, autoEnded);
    return [closed, closed ? null : unlinkCardio(id)] as const;
  });
  const deletedIds = kept ? [] : active.exercises.map((e) => e.id);
  const undo = () =>
    transact(() => {
      const reopened = reopenSession(id, Date.now(), deletedIds);
      if (reopened) relink?.();
      return reopened;
    });
  return { sessionId: id, kept, undo };
}

export function finishWorkout(now = Date.now()): FinishResult | null {
  const active = getActiveWorkout();
  return active && close(active, now, false);
}

/** 오래 입력이 없던 운동을 마지막 세트를 완료한 시각으로 끝낸다. 앱을 열 때와 켜 둔 동안 확인한다. */
export function finishAbandonedWorkout(now = Date.now()): FinishResult | null {
  const active = getActiveWorkout();
  if (!active || !isAbandoned(active.state.lastInputAt, now)) return null;
  const endedAt = lastCompletedSet(active.exercises)?.completedAt ?? now;
  return close(active, endedAt, true);
}
