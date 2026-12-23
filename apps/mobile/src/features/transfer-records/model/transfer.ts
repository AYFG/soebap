import { getConnection } from '@/entities/server-connection';
import { checkReferences, mergeRecords, readAllRecords, readArchive, writeArchive, type Archive } from '@/entities/sync-record';
import { pickText, saveToFolder, shareText } from '@/shared/files';
import { localDate } from '@/shared/lib';

/** 모든 기록을 파일 하나로 내보낸다. 폴더를 고르지 않고 닫으면 false */
export async function exportRecords(to: 'FOLDER' | 'APP', now = Date.now()): Promise<boolean> {
  const [name, text] = [`soebap-${localDate(now)}.json`, writeArchive(readAllRecords(), now)];
  if (to === 'FOLDER') return saveToFolder(name, text);
  await shareText(name, text);
  return true;
}

/** 가져올 파일을 고르고 확인한다. 아직 아무것도 바꾸지 않는다. 닫으면 null */
export async function pickRecords(): Promise<Archive | null> {
  const text = await pickText();
  if (text === null) return null;
  const archive = readArchive(text);
  checkReferences(archive.records);
  return archive;
}

/** 파일의 기록을 이 휴대폰의 기록과 합치고, 새로 들어오거나 바뀐 수를 돌려준다. */
export const importRecords = ({ records }: Archive): number => mergeRecords(records, { connected: getConnection() !== null });
