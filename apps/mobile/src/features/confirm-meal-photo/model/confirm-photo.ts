import { updatePhoto, type MealPhoto, type PhotoFood } from '@/entities/meal-photo';
import { transact } from '@/shared/db';

type Recorded = { itemIds: string[]; undo: () => void };

/** 사진의 음식을 기록하고 '확인할 사진'에서 뺀다. 기록한 음식은 record 가 돌려준 id 로 사진에 이어 둔다. */
export function confirmPhoto(photo: MealPhoto, foods: readonly PhotoFood[], record: (foods: readonly Omit<PhotoFood, 'unsure'>[]) => Recorded, now = Date.now()): () => void {
  return transact(() => {
    const { itemIds, undo } = record(foods.map(({ unsure: _, ...f }) => f));
    updatePhoto(photo.id, { confirmedAt: now, itemIds });
    return () =>
      transact(() => {
        undo();
        updatePhoto(photo.id, { confirmedAt: null, itemIds: null });
      });
  });
}
