import type { SessionExercise } from '@/entities/workout';
import { doneSetLabels } from '@/features/edit-set';

/** 남은 종목의 목표와 오늘 끝낸 세트. '2 / 4세트 · 6–10회 · 60×10 @8 · 60×9' 세트를 펼쳐 따로 보이면 목표만 적는다. */
export function describeGoal(item: SessionExercise, open = false): string {
  const count = `${item.sets.length > 0 ? `${item.sets.length} / ` : ''}${item.targetSets}세트`;
  return [count, `${item.minReps}–${item.maxReps}회`, ...(open ? [] : doneSetLabels(item))].join(' · ');
}
