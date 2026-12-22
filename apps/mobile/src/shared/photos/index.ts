import { Directory, File, Paths } from 'expo-file-system';

// 음식 사진은 앱의 문서 폴더에만 두고 서버로 보내지 않는다.
const folder = () => new Directory(Paths.document, 'meal-photos');
const fileOf = (id: string) => new File(folder(), `${id}.jpg`);

export const photoUri = (id: string): string => fileOf(id).uri;

export function savePhoto(id: string, sourceUri: string): void {
  folder().create({ intermediates: true, idempotent: true });
  new File(sourceUri).copySync(fileOf(id));
}

/** 목록에서 지운 사진의 파일을 치운다. 되돌릴 수 있도록 지울 때 바로 없애지 않고 앱을 열 때 정리한다. */
export function removeUnusedPhotos(usedIds: ReadonlySet<string>): void {
  const dir = folder();
  if (!dir.exists) return;
  for (const file of dir.list()) if (file instanceof File && !usedIds.has(file.name.replace(/\.jpg$/, ''))) file.delete();
}
