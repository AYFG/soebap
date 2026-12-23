import { useState } from 'react';
import { View } from 'react-native';

import { ArchiveError, type Archive } from '@/entities/sync-record';
import { exportRecords, importRecords, pickRecords } from '@/features/transfer-records';
import { upload } from '@/features/upload-changes';
import { formatDate, localDate } from '@/shared/lib';
import { Button, Txt } from '@/shared/ui';

/** 화면이 '…중'으로 바뀐 것을 그린 다음에 오래 걸리는 일을 한다. */
const painted = () => new Promise((resolve) => setTimeout(resolve, 50));

const describe = (e: unknown): string => {
  if (!(e instanceof ArchiveError)) return '파일을 읽거나 쓰지 못했습니다. 휴대폰의 기록은 그대로입니다.';
  return e.reason === 'NEWER'
    ? '더 새로운 쇠밥이 만든 파일입니다. 앱을 새 버전으로 바꾼 뒤 다시 하세요.'
    : '쇠밥의 기록 파일이 아니거나 망가졌습니다. 휴대폰의 기록은 그대로입니다.';
};

export function TransferSection() {
  const [busy, setBusy] = useState<'EXPORT' | 'IMPORT' | null>(null);
  const [exported, setExported] = useState<string | null>(null);
  const [imported, setImported] = useState<string | null>(null);
  const [archive, setArchive] = useState<Archive | null>(null);

  const run = async (kind: 'EXPORT' | 'IMPORT', show: (message: string | null) => void, work: () => Promise<string | null>) => {
    setBusy(kind);
    show(null);
    try {
      await painted();
      show(await work());
    } catch (e) {
      show(describe(e));
    } finally {
      setBusy(null);
    }
  };

  const save = () => run('EXPORT', setExported, async () => ((await exportRecords('FOLDER')) ? '고른 폴더에 저장했습니다.' : null));
  const send = () => run('EXPORT', setExported, async () => ((await exportRecords('APP')), null));
  const pick = () => run('IMPORT', setImported, async () => (setArchive(await pickRecords()), null));
  const merge = (file: Archive) =>
    run('IMPORT', setImported, async () => {
      setArchive(null);
      await painted();
      const changed = importRecords(file);
      void upload({ retryRejected: false });
      return `기록 ${file.records.length.toLocaleString()}개를 합쳤습니다. 새로 들어오거나 바뀐 것은 ${changed.toLocaleString()}개입니다.`;
    });

  return (
    <View>
      <Txt className="pt-6 text-xl font-semibold">내보내기</Txt>
      <Txt className="mt-2 text-muted">
        운동, 식단, 체중, 목표, 루틴을 파일 하나로 만듭니다. 음식 사진과 질문 대화, 앱 설정은 들어가지 않습니다. 파일을 가진 사람은 기록을 볼 수 있습니다.
      </Txt>
      <View className="mt-4 flex-row gap-2">
        <Button label="휴대폰에 저장" variant="line" className="flex-1" disabled={busy !== null} onPress={() => void save()} />
        <Button label="다른 앱으로 보내기" variant="line" className="flex-1" disabled={busy !== null} onPress={() => void send()} />
      </View>
      <Status text={busy === 'EXPORT' ? '내보내는 중' : exported} />

      <Txt className="pt-10 text-xl font-semibold">가져오기</Txt>
      <Txt className="mt-2 text-muted">내보낸 파일의 기록을 이 휴대폰의 기록과 합칩니다. 같은 기록은 더 나중에 고친 것을 남기고, 이 휴대폰에만 있는 기록은 그대로 둡니다. 이름이 같은 종목과 자주 먹는 메뉴, 같은 날의 체중과 목표는 하나로 모읍니다.</Txt>
      {archive ? (
        <View className="mt-4">
          <Txt>
            {`이 파일의 기록 ${archive.records.length.toLocaleString()}개를 합칠까요? 합친 뒤에는 되돌릴 수 없습니다. 내보낸 날은 ${archive.exportedAt.slice(0, 4)}년 ${formatDate(localDate(Date.parse(archive.exportedAt)))}입니다.`}
          </Txt>
          <View className="mt-3 flex-row gap-2">
            <Button label="취소" variant="line" className="flex-1" onPress={() => setArchive(null)} />
            <Button label="가져오기" variant="line" className="flex-1" onPress={() => void merge(archive)} />
          </View>
        </View>
      ) : (
        <Button label="파일 고르기" variant="line" className="mt-4" disabled={busy !== null} onPress={() => void pick()} />
      )}
      <Status text={busy === 'IMPORT' ? '가져오는 중' : imported} />
    </View>
  );
}

function Status({ text }: { text: string | null }) {
  return text ? (
    <Txt accessibilityLiveRegion="polite" className="mt-3">
      {text}
    </Txt>
  ) : null;
}
