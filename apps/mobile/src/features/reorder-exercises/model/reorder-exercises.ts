import { isRemaining, listSessionExercises, touchState, updateSessionExercise } from '@/entities/workout';
import { transact } from '@/shared/db';

/** 남은 종목끼리만 자리를 바꾼다. 끝낸 종목의 자리와 원래 루틴은 그대로다. */
export function reorderExercises(sessionId: string, orderedIds: readonly string[], now = Date.now()): void {
  transact(() => {
    const remaining = listSessionExercises(sessionId).filter(isRemaining);
    const slots = remaining.map((e) => e.position).sort((a, b) => a - b);
    const before = new Map(remaining.map((e) => [e.id, e.position]));
    orderedIds
      .filter((id) => before.has(id))
      .forEach((id, i) => {
        const position = slots[i];
        if (position !== undefined && before.get(id) !== position) updateSessionExercise(id, { position });
      });
    touchState(sessionId, now);
  });
}

/** 순서를 정하고 첫 세트로 넘어간다. */
export function confirmOrder(sessionId: string, now = Date.now()): void {
  touchState(sessionId, now, { ordered: true });
}
