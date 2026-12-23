import { deletePhoto } from '@/entities/meal-photo';
import { deletePhotoFile } from '@/shared/photos';

/** 사진만 지우고 음식 기록은 남긴다. 파일도 바로 지우므로 되돌릴 수 없다. */
export function deleteMealPhoto(id: string): void {
  deletePhoto(id);
  try {
    deletePhotoFile(id);
  } catch (error) {
    // 목록에서는 이미 빠졌으므로 앱을 다시 열 때 정리한다.
    console.warn('사진 파일을 지우지 못했습니다', error);
  }
}
