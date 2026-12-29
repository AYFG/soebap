import { addSet, getSet, removeSet, type NewSet, type WorkoutSet } from '@/entities/workout-set';
import {
  closeSession,
  currentExercise,
  getActiveWorkout,
  getWorkout,
  lastCompletedSet,
  reopenSession,
  REST_CLEARED,
  touchState,
} from '@/entities/workout';
import { transact } from '@/shared/db';

/** 잘못 두 번 눌러도 세트가 두 개 생기지 않게 하는 간격 */
const DOUBLE_TAP_MS = 700;

export type CompleteResult = { kind: 'IGNORED' } | { kind: 'RESTING' } | { kind: 'FINISHED'; sessionId: string };

/** 세트를 기록하고 휴식을 시작한다. 마지막 종목의 마지막 세트면 운동을 끝낸다. */
export function completeSet(set: NewSet, now = Date.now()): CompleteResult {
  return transact(() => {
    const active = getActiveWorkout();
    const exercise = active?.exercises.find((e) => e.id === set.sessionExerciseId);
    if (!active || !exercise) return { kind: 'IGNORED' };
    const last = lastCompletedSet(active.exercises);
    // 기기 시각을 뒤로 돌리면 간격이 음수다. 그때는 막지 않는다.
    const since = last?.completedAt ? now - last.completedAt : null;
    if (since !== null && since >= 0 && since < DOUBLE_TAP_MS) return { kind: 'IGNORED' };

    const setId = addSet(set, now);
    const next = getActiveWorkout()!;
    if (!currentExercise(next.exercises)) {
      closeSession(next, now);
      return { kind: 'FINISHED', sessionId: active.session.id };
    }
    touchState(active.session.id, now, {
      restStartedAt: now,
      restEndsAt: now + exercise.exercise.restSeconds * 1000,
      restSetId: setId,
    });
    return { kind: 'RESTING' };
  });
}

/** 휴식 중에 방금 완료한 세트를 되돌린다. 되돌린 세트의 값은 입력에 다시 채운다. */
export function undoSet(now = Date.now()): WorkoutSet | null {
  return transact(() => {
    const active = getActiveWorkout();
    const set = active?.state.restSetId ? getSet(active.state.restSetId) : undefined;
    if (!active || !set || set.deleted) return null;
    removeSet(set.id);
    touchState(active.session.id, now, REST_CLEARED);
    return set;
  });
}

/** 마지막 세트를 완료해 끝난 운동을 그 세트 앞으로 되돌린다. */
export function undoFinalSet(sessionId: string, now = Date.now()): WorkoutSet | null {
  return transact(() => {
    const set = lastCompletedSet(getWorkout(sessionId)?.exercises ?? []);
    if (!set || !reopenSession(sessionId, now)) return null;
    removeSet(set.id);
    return set;
  });
}
