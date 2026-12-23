import { beforeAll, expect, test, vi } from 'vitest';

import { insertPhotos, listPhotoIds } from '@/entities/meal-photo';
import { migrateDatabase } from '@/shared/db';

import { removeLeftovers } from './model/leftovers';

const calls = vi.hoisted(() => [] as unknown[]);
vi.mock('@/shared/photos', () => ({
  hasPhotoFile: (id: string) => id === 'kept',
  removeUnusedPhotos: (used: Set<string>) => void calls.push([...used].sort()),
  removeTemporaryPhotos: () => void calls.push('사진'),
}));
vi.mock('@/shared/files', () => ({ removeTemporaryExports: () => void calls.push('내보낸 파일') }));

beforeAll(migrateDatabase);

test('앱을 열 때 파일이 없는 사진을 치우고, 확인할 음식이 남은 사진과 쓰는 파일은 둔다', () => {
  const photo = { date: '2030-01-10', slot: null, takenAt: null, confirmedAt: null, foods: null, draft: null, itemIds: null, analysisError: null };
  insertPhotos([{ ...photo, id: 'kept' }, { ...photo, id: 'lost' }, { ...photo, id: 'lost-saved', confirmedAt: 1 }, { ...photo, id: 'to-check', foods: [] }]);
  removeLeftovers();
  expect(listPhotoIds().sort()).toEqual(['kept', 'to-check']);
  expect(calls).toEqual(['사진', '내보낸 파일', ['kept', 'to-check']]);
});
