import {
  addSessionExercise,
  REST_CLEARED,
  touchState,
  updateSessionExercise,
  type SessionExercise,
} from '@/entities/workout';
import { listSets, removeSet } from '@/entities/workout-set';
import { transact } from '@/shared/db';

/** 오늘만 다른 종목으로 바꾼다. 완료한 세트는 원래 종목에 남는다. 되돌리는 함수를 돌려준다. */
export function swapExercise(from: SessionExercise, exerciseId: string, now = Date.now()): () => void {
  const { sessionId, targetSets, minReps, maxReps, position } = from;
  const addedId = transact(() => {
    updateSessionExercise(from.id, { status: 'SWAPPED' });
    touchState(sessionId, now);
    return addSessionExercise(sessionId, { exerciseId, targetSets, minReps, maxReps }, position);
  });
  return () =>
    transact(() => {
      for (const set of listSets(addedId)) removeSet(set.id);
      updateSessionExercise(addedId, { deleted: true });
      updateSessionExercise(from.id, { status: 'ACTIVE' });
      touchState(sessionId, Date.now(), REST_CLEARED);
    });
}
