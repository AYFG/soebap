import { NEW_EXERCISE_TARGET } from '@/entities/routine';
import {
  addSessionExercise,
  closeSession,
  getActiveWorkout,
  getWorkout,
  lastCompletedSet,
  listSessionExercises,
  reopenSession,
  REST_CLEARED,
  touchState,
  updateSession,
  updateSessionExercise,
} from '@/entities/workout';
import { listSets, removeSet } from '@/entities/workout-set';
import { transact } from '@/shared/db';

/** 오늘 운동의 맨 뒤에 고른 순서대로 종목을 넣는다. 루틴은 그대로다. 되돌리는 함수를 돌려준다. */
export function addExercises(sessionId: string, exerciseIds: readonly string[], now = Date.now()): () => void {
  const addedIds = transact(() => {
    let position = Math.max(-1, ...listSessionExercises(sessionId).map((e) => e.position));
    touchState(sessionId, now);
    return exerciseIds.map((exerciseId) =>
      addSessionExercise(sessionId, { ...NEW_EXERCISE_TARGET, exerciseId }, ++position),
    );
  });
  return () =>
    transact(() => {
      const setIds = addedIds.flatMap((id) => listSets(id).map((s) => s.id));
      const restSetId = getActiveWorkout()?.state.restSetId;
      for (const id of setIds) removeSet(id);
      for (const id of addedIds) updateSessionExercise(id, { deleted: true });
      // 다른 종목을 하고 쉬는 중이면 그 휴식은 이어 간다.
      touchState(sessionId, Date.now(), restSetId && setIds.includes(restSetId) ? REST_CLEARED : {});
    });
}

/**
 * 끝낸 운동을 다시 열고 종목을 넣는다. 다른 운동을 하고 있으면 아무것도 하지 않고 null.
 * 되돌리면 원래 끝낸 시각으로 다시 끝내고 true. 그사이 다른 종목의 세트를 했으면 종목만 빼고 false.
 */
export function resumeWithExercises(
  sessionId: string,
  exerciseIds: readonly string[],
  now = Date.now(),
): (() => boolean) | null {
  return transact(() => {
    const before = getWorkout(sessionId);
    if (!before || !reopenSession(sessionId, now)) return null;
    const { endedAt, autoEnded } = before.session;
    const lastSetId = lastCompletedSet(before.exercises)?.id;
    const removeAdded = addExercises(sessionId, exerciseIds, now);
    return () =>
      transact(() => {
        removeAdded();
        if (lastCompletedSet(listSessionExercises(sessionId))?.id !== lastSetId) return false;
        const active = getActiveWorkout();
        if (active?.session.id === sessionId) closeSession(active, endedAt, autoEnded);
        else updateSession(sessionId, { endedAt, autoEnded });
        return true;
      });
  });
}
