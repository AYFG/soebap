import { findSameName, getExercise, updateExercise, type Exercise } from '@/entities/exercise';
import { listRoutines, renameRoutinesWith, setRoutineExerciseDeleted, type Routine } from '@/entities/routine';
import { transact } from '@/shared/db';

export type ExerciseValues = Pick<Exercise, 'name' | 'bodyPart' | 'restSeconds' | 'incrementKg' | 'barWeightKg'>;

/** 종목을 고치고 되돌리는 함수를 돌려준다. 지난 기록은 같은 종목에 그대로 이어진다. */
export function saveExercise(id: string, values: ExerciseValues): () => void {
  const name = values.name.trim();
  const before = getExercise(id);
  if (name === '' || (name !== before.name && findSameName(name, id))) throw new Error('쓸 수 없는 종목 이름입니다');
  const apply = (v: ExerciseValues) =>
    transact(() => {
      updateExercise(id, v);
      renameRoutinesWith(id);
    });
  const { bodyPart, restSeconds, incrementKg, barWeightKg } = before;
  apply({ ...values, name });
  return () => apply({ name: before.name, bodyPart, restSeconds, incrementKg, barWeightKg });
}

/** 숨기면 어느 루틴에서 빠지는지. onlyIn 에 있으면 빈 루틴이 되므로 숨길 수 없다. */
export function planHide(id: string): { routines: Routine[]; onlyIn: Routine[] } {
  const routines = listRoutines().filter((r) => r.exercises.some((e) => e.exerciseId === id));
  return { routines, onlyIn: routines.filter((r) => r.exercises.every((e) => e.exerciseId === id)) };
}

/** 고르는 목록과 루틴에서 뺀다. 지난 기록과 하고 있는 운동은 그대로다. */
export function hideExercise(id: string): () => void {
  const { routines, onlyIn } = planHide(id);
  if (onlyIn.length > 0) throw new Error('이 종목만 든 루틴이 있습니다');
  const items = routines.flatMap((r) => r.exercises.filter((e) => e.exerciseId === id));
  transact(() => {
    for (const item of items) setRoutineExerciseDeleted(item, true);
    updateExercise(id, { deleted: true });
  });
  return () =>
    transact(() => {
      updateExercise(id, { deleted: false });
      for (const item of items) setRoutineExerciseDeleted(item, false);
    });
}

/** 숨긴 종목을 다시 고를 수 있게 한다. 뺀 루틴에는 넣지 않는다. */
export function unhideExercise(id: string): () => void {
  updateExercise(id, { deleted: false });
  return () => updateExercise(id, { deleted: true });
}
