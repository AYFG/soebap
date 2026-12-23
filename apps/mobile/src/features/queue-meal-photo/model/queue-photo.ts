import { launchImageLibraryAsync } from 'expo-image-picker';

import { slotAt, type MealSlot } from '@/entities/meal';
import { deletePhoto, getPhoto, insertPhotos, parseTakenAt } from '@/entities/meal-photo';
import { localDate, uuidv7 } from '@/shared/lib';
import { savePhoto } from '@/shared/photos';

export type NewPhoto = { uri: string; date: string; slot: MealSlot | null; takenAt: number | null };

/** 파일을 앱 안에 복사하고 '확인할 사진'에 넣는다. 되돌리는 함수를 돌려준다. */
export function queuePhotos(photos: readonly NewPhoto[]): () => void {
  const rows = photos.map(({ uri, ...rest }) => {
    const id = uuidv7();
    savePhoto(id, uri);
    return { id, ...rest, confirmedAt: null, foods: null, draft: null, itemIds: null, analysisError: null };
  });
  insertPhotos(rows);
  return () => rows.forEach((r) => deletePhoto(r.id));
}

export const capturedPhoto = (uri: string, slot: MealSlot, now = Date.now()): NewPhoto => ({ uri, slot, date: localDate(now), takenAt: now });

/**
 * 앨범에서 여러 장을 고른다. 찍은 시각으로 날짜와 끼니를 나누고, 시각이 없으면 오늘로 두고 끼니를 비운다.
 * target 을 주면(지난 기록의 끼니에 추가할 때) 그 날짜와 끼니로 넣는다.
 */
export async function pickFromAlbum(target: { date: string; slot: MealSlot } | null): Promise<NewPhoto[]> {
  const result = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, exif: true, quality: 0.8 });
  const now = Date.now();
  return (result.assets ?? []).map(({ uri, exif }) => {
    const takenAt = parseTakenAt(exif, now);
    if (target) return { uri, takenAt, ...target };
    return takenAt === null
      ? { uri, takenAt, date: localDate(now), slot: null }
      : { uri, takenAt, date: localDate(takenAt), slot: slotAt(takenAt) };
  });
}

/** 확인하지 않고 버린다. 파일은 앱을 다시 열 때 정리한다. */
export function discardPhoto(id: string): () => void {
  const photo = getPhoto(id);
  deletePhoto(id);
  return () => {
    if (photo) insertPhotos([photo]);
  };
}
