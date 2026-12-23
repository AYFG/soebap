import { listPhotoIds, removeLostPhotos } from '@/entities/meal-photo';
import { removeTemporaryExports } from '@/shared/files';
import { hasPhotoFile, removeTemporaryPhotos, removeUnusedPhotos } from '@/shared/photos';

/** 앱을 열 때 버린 사진의 파일과, 백업에서 돌아와 파일이 없는 사진을 치운다. */
export function removeLeftovers(): void {
  removeTemporaryPhotos();
  removeTemporaryExports();
  removeLostPhotos(hasPhotoFile);
  removeUnusedPhotos(new Set(listPhotoIds()));
}
