import { isRemaining, listSessionExercises, touchState, updateSessionExercise, type SessionExercise, type WorkoutSession } from '@/entities/workout';
import { removeSet, updateSet, type WorkoutSet } from '@/entities/workout-set';
import { transact } from '@/shared/db';

import { addPastSet } from './edit-past-workout';

/*
 * 운동하는 중에 끝낸 세트를 더하고 지운다. 끝낸 종목은 목표 세트도 남은 만큼 맞춘다.
 * 목표를 그대로 두면 세트를 지운 종목이 다시 남은 종목이 되어 하던 종목을 밀어낸다.
 * 아직 남은 종목은 목표를 그대로 두어, 지운 만큼 다시 하게 한다. 목표를 줄이면 하던 종목이 끝나 버린다.
 */

const saved = (item: SessionExercise) => listSessionExercises(item.sessionId).find((e) => e.id === item.id) ?? item;

export function addDoneSet(session: Pick<WorkoutSession, 'id' | 'date'>, item: SessionExercise): { setId: string; undo: () => void } {
  return transact(() => {
    const { targetSets, sets } = saved(item);
    const added = addPastSet(session, saved(item), false);
    updateSessionExercise(item.id, { targetSets: Math.max(targetSets, sets.length + 1) });
    touchState(session.id);
    return {
      setId: added.setId,
      undo: () =>
        transact(() => {
          added.undo();
          updateSessionExercise(item.id, { targetSets });
          touchState(session.id);
        }),
    };
  });
}

/** 끝낸 종목은 본 세트를 모두 지우면 건너뛴 종목이 되어 다시 할 수 있다. */
export function removeDoneSet(item: SessionExercise, set: WorkoutSet): () => void {
  return transact(() => {
    const before = saved(item);
    if (isRemaining(before)) {
      removeSet(set.id);
      touchState(item.sessionId);
      return () =>
        transact(() => {
          updateSet(set.id, { deleted: false });
          touchState(item.sessionId);
        });
    }
    const { status, targetSets, sets } = before;
    const left = sets.filter((s) => s.id !== set.id).length;
    removeSet(set.id);
    if (status === 'ACTIVE') updateSessionExercise(item.id, left === 0 ? { status: 'SKIPPED' } : { targetSets: Math.min(targetSets, left) });
    touchState(item.sessionId);
    return () =>
      transact(() => {
        updateSet(set.id, { deleted: false });
        updateSessionExercise(item.id, { status, targetSets });
        touchState(item.sessionId);
      });
  });
}
