import { touchState, updateSessionExercise, type SessionExercise } from '@/entities/workout';
import { transact } from '@/shared/db';

/** 오늘만 건너뛰거나 다시 한다. 완료한 세트는 남는다. */
export function setExerciseSkipped(item: SessionExercise, skipped: boolean, now = Date.now()): void {
  transact(() => {
    updateSessionExercise(item.id, { status: skipped ? 'SKIPPED' : 'IN_PROGRESS' });
    touchState(item.sessionId, now);
  });
}
