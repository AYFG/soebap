import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';

const MIME = 'application/json';
const MAX_BYTES = 50_000_000;
/** 공유한 파일은 받는 앱이 읽는 동안 있어야 하므로, 다음에 내보내거나 앱을 열 때 치운다. */
const folder = () => new Directory(Paths.cache, 'Export');

export function removeTemporaryExports(): void {
  if (folder().exists) folder().delete();
}

/** 안드로이드는 저장소의 맨 위와 다운로드 폴더를 고르지 못하게 하므로 문서 폴더에서 연다. */
const DOCUMENTS = 'content://com.android.externalstorage.documents/document/primary%3ADocuments';

const isCancel = (e: unknown) => /cancel/i.test(`${(e as { code?: string }).code ?? ''} ${(e as Error).message}`);

/** 사용자가 고른 폴더에 저장한다. 고르지 않고 닫으면 false */
export async function saveToFolder(name: string, text: string): Promise<boolean> {
  let target: Directory;
  try {
    target = await Directory.pickDirectoryAsync(DOCUMENTS);
  } catch (e) {
    if (isCancel(e)) return false;
    throw e;
  }
  const file = target.createFile(name, MIME);
  try {
    file.write(text);
  } catch (e) {
    file.delete();
    throw e;
  }
  return true;
}

/** 다른 앱으로 보낸다. 보냈는지 취소했는지는 알 수 없다. */
export async function shareText(name: string, text: string): Promise<void> {
  if (!(await isAvailableAsync())) throw new Error('공유할 수 없습니다');
  removeTemporaryExports();
  folder().create({ intermediates: true, idempotent: true });
  const file = new File(folder(), name);
  file.write(text);
  await shareAsync(file.uri, { mimeType: MIME });
}

/** 고른 파일의 내용. 닫으면 null, 기록 파일이라기에 너무 크면 빈 글 */
export async function pickText(): Promise<string | null> {
  // 메신저나 드라이브를 거치면 종류가 바뀌기도 하므로 모든 파일에서 고른다.
  const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (picked.canceled) return null;
  return (picked.result.size ?? 0) > MAX_BYTES ? '' : picked.result.text();
}
