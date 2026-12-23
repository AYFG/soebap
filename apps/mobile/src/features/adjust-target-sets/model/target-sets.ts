import {
  closeSession,
  getActiveWorkout,
  getWorkout,
  lastCompletedSet,
  reopenSession,
  touchState,
  updateSession,
  updateSessionExercise,
  type SessionExercise,
} from '@/entities/workout';
import { transact } from '@/shared/db';

const MAX_SETS = 100;

/** 이미 한 세트보다 적게, 또는 0세트로 줄이지 않는다. 안 하려면 건너뛴다. */
export const targetRange = (item: Pick<SessionExercise, 'sets'>) => ({ min: Math.max(1, item.sets.length), max: MAX_SETS });

/** 오늘 할 세트 수만 바꾼다. 루틴과 휴식은 그대로다. 바꾼 수와 되돌리는 함수를 돌려주고, 바꿀 수 없으면 null */
export function changeTargetSets(id: string, delta: 1 | -1, now = Date.now()): { targetSets: number; undo: () => void } | null {
  return transact(() => {
    const active = getActiveWorkout();
    const item = active?.exercises.find((e) => e.id === id);
    if (!active || !item) return null;
    const targetSets = item.targetSets + delta;
    const { min, max } = targetRange(item);
    if (targetSets < min || targetSets > max) return null;
    updateSessionExercise(id, { targetSets });
    touchState(active.session.id, now);
    return { targetSets, undo: () => updateSessionExercise(id, { targetSets: item.targetSets }) };
  });
}

/**
 * 마지막 세트로 끝난 운동을 다시 열고 그 종목을 한 세트 더 한다. 다른 운동을 하고 있으면 아무것도 하지 않고 null.
 * 되돌리면 원래 끝낸 시각으로 다시 끝내고 true. 그사이 세트를 더 했으면 목표만 되돌리고 false.
 */
export function resumeWithSet(sessionId: string, item: SessionExercise, now = Date.now()): (() => boolean) | null {
  return transact(() => {
    const before = getWorkout(sessionId);
    if (!before || item.sets.length >= MAX_SETS || !reopenSession(sessionId, now)) return null;
    const { endedAt, autoEnded } = before.session;
    const lastSetId = lastCompletedSet(before.exercises)?.id;
    updateSessionExercise(item.id, { targetSets: item.sets.length + 1 });
    return () =>
      transact(() => {
        updateSessionExercise(item.id, { targetSets: item.targetSets });
        if (lastCompletedSet(getWorkout(sessionId)?.exercises ?? [])?.id !== lastSetId) return false;
        const active = getActiveWorkout();
        if (active?.session.id === sessionId) closeSession(active, endedAt, autoEnded);
        else updateSession(sessionId, { endedAt, autoEnded });
        return true;
      });
  });
}
