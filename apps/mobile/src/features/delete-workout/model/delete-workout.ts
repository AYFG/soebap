import { unlinkCardio } from '@/entities/cardio';
import { deleteSession } from '@/entities/workout';
import { transact } from '@/shared/db';

/** 운동을 지운다. 묶인 유산소는 따로 기록한 것으로 남긴다. */
export function deleteWorkout(id: string): () => void {
  const [relink, restore] = transact(() => [unlinkCardio(id), deleteSession(id)] as const);
  return () =>
    transact(() => {
      restore();
      relink();
    });
}
