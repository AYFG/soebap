import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

// 음식 사진은 앱의 문서 폴더에만 보관한다. 서버에는 분석할 때만 작게 줄여 보낸다.
const folder = () => new Directory(Paths.document, 'meal-photos');
const fileOf = (id: string) => new File(folder(), `${id}.jpg`);

export const photoUri = (id: string): string => fileOf(id).uri;

export function savePhoto(id: string, sourceUri: string): void {
  folder().create({ intermediates: true, idempotent: true });
  new File(sourceUri).copySync(fileOf(id));
}

const LONG_SIDE = 1568;

/** 분석용으로 줄인 JPEG. 다시 저장하므로 찍은 위치 같은 EXIF 정보가 빠진다. */
export async function readForAnalysis(id: string): Promise<Uint8Array<ArrayBuffer>> {
  const context = ImageManipulator.manipulate(photoUri(id));
  let image = await context.renderAsync();
  const { width, height } = image;
  if (Math.max(width, height) > LONG_SIDE) {
    image = await context.resize(width >= height ? { width: LONG_SIDE } : { height: LONG_SIDE }).renderAsync();
  }
  const { uri } = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const file = new File(uri);
  try {
    return await file.bytes();
  } finally {
    file.delete();
  }
}

export const hasPhotoFile = (id: string): boolean => fileOf(id).exists;

export function deletePhotoFile(id: string): void {
  const file = fileOf(id);
  if (file.exists) file.delete();
}

/** 휴대폰에 둔 음식 사진의 수와 크기 */
export function measurePhotos(): { count: number; bytes: number } {
  const dir = folder();
  const files = dir.exists ? dir.list().filter((f): f is File => f instanceof File) : [];
  return { count: files.length, bytes: files.reduce((sum, f) => sum + (f.size ?? 0), 0) };
}

/** 카메라와 앨범이 임시 폴더에 남긴 원본. 앱의 문서 폴더에 복사해 두었으므로 필요 없다. */
export function removeTemporaryPhotos(): void {
  for (const name of ['Camera', 'ImagePicker']) {
    const dir = new Directory(Paths.cache, name);
    if (dir.exists) dir.delete();
  }
}

/** 목록에서 지운 사진의 파일을 치운다. 되돌릴 수 있도록 지울 때 바로 없애지 않고 앱을 열 때 정리한다. */
export function removeUnusedPhotos(usedIds: ReadonlySet<string>): void {
  const dir = folder();
  if (!dir.exists) return;
  for (const file of dir.list()) if (file instanceof File && !usedIds.has(file.name.replace(/\.jpg$/, ''))) file.delete();
}
