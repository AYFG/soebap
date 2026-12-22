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

/** 목록에서 지운 사진의 파일을 치운다. 되돌릴 수 있도록 지울 때 바로 없애지 않고 앱을 열 때 정리한다. */
export function removeUnusedPhotos(usedIds: ReadonlySet<string>): void {
  const dir = folder();
  if (!dir.exists) return;
  for (const file of dir.list()) if (file instanceof File && !usedIds.has(file.name.replace(/\.jpg$/, ''))) file.delete();
}
