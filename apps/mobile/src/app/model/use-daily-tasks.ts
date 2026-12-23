import { useEffect } from 'react';
import { AppState } from 'react-native';

import { listPhotoIds, removeLostPhotos } from '@/entities/meal-photo';
import { applyHabitualSkips } from '@/features/skip-meal';
import { localDate } from '@/shared/lib';
import { removeTemporaryExports } from '@/shared/files';
import { hasPhotoFile, removeTemporaryPhotos, removeUnusedPhotos } from '@/shared/photos';

/** 늘 거르는 끼니를 날짜가 바뀔 때마다 채우고, 버린 사진의 파일은 앱을 열 때 치운다. */
export function useDailyTasks(): void {
  useEffect(() => {
    try {
      removeTemporaryPhotos();
      removeTemporaryExports();
      removeLostPhotos(hasPhotoFile);
      removeUnusedPhotos(new Set(listPhotoIds()));
    } catch (error) {
      console.warn('버린 사진을 치우지 못했습니다', error);
    }
    const check = () => applyHabitualSkips(localDate(Date.now()));
    check();
    const timer = setInterval(check, 60_000);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
}
