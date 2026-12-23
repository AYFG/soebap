import { updatePhoto, type MealPhoto, type PhotoFood } from '@/entities/meal-photo';
import { transact } from '@/shared/db';

/** 사진의 음식을 기록하고 '확인할 사진'에서 뺀다. record 는 기록하고 되돌리는 함수를 돌려주는 함수다. */
export function confirmPhoto(photo: MealPhoto, foods: readonly PhotoFood[], record: (foods: readonly Omit<PhotoFood, 'unsure'>[]) => () => void, now = Date.now()): () => void {
  return transact(() => {
    const undoRecord = record(foods.map(({ unsure: _, ...f }) => f));
    updatePhoto(photo.id, { confirmedAt: now });
    return () =>
      transact(() => {
        undoRecord();
        updatePhoto(photo.id, { confirmedAt: null });
      });
  });
}
