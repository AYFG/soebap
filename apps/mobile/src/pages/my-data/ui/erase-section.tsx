import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { connectionQuery, describeEraseError } from '@/entities/server-connection';
import { eraseServerRecords, wipePhone } from '@/features/erase-data';
import { upload } from '@/features/upload-changes';
import { Button, dismissUndo, Txt } from '@/shared/ui';

type Target = 'PHONE' | 'SERVER' | 'BOTH';

const DONE: Record<Target, string> = {
  PHONE: '휴대폰의 기록을 모두 지웠습니다.',
  SERVER: '서버의 내 기록을 모두 지우고 연결을 끊었습니다. 휴대폰의 기록은 그대로입니다.',
  BOTH: '서버와 휴대폰의 기록을 모두 지웠습니다.',
};

export function EraseSection() {
  const { data: connection } = useQuery(connectionQuery);
  const [asking, setAsking] = useState<'PHONE' | 'SERVER' | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const connected = !!connection && !connection.revoked;

  const erase = async (target: Target) => {
    setBusy(true);
    setMessage(null);
    try {
      if (target !== 'PHONE') await eraseServerRecords(() => upload({ retryRejected: false }));
      if (target !== 'SERVER') {
        dismissUndo();
        await wipePhone();
      }
      setMessage(DONE[target]);
    } catch (e) {
      setMessage(target === 'PHONE' ? '모두 지우지 못했습니다. 앱을 다시 연 뒤 확인하세요.' : describeEraseError(e));
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };
  const ask = (next: typeof asking) => {
    setMessage(null);
    setAsking(next);
  };

  return (
    <View>
      <Txt className="pt-10 text-xl font-semibold">지우기</Txt>
      <Txt className="mt-2 text-muted">되돌릴 수 없습니다. 남겨 둘 기록이 있으면 먼저 내보내세요.</Txt>
      {asking === 'PHONE' ? (
        <Confirm
          text={`이 휴대폰의 운동, 식단, 체중, 목표, 루틴, 질문 대화, 음식 사진과 설정을 모두 지웁니다. 진행 중인 운동도 지웁니다.${connection ? ' 서버의 기록은 그대로 두고 연결을 끊습니다. 다시 연결하면 서버의 기록을 가져올 수 있습니다.' : ''} 내보낸 파일은 남고, 구글 백업에는 다음 백업 때까지 남습니다.`}
        >
          <Button label="취소" variant="line" className="flex-1" disabled={busy} onPress={() => ask(null)} />
          <Button label={busy ? '지우는 중' : '모두 지우기'} variant="line" className="flex-1" disabled={busy} onPress={() => void erase('PHONE')} />
        </Confirm>
      ) : asking === 'SERVER' ? (
        <Confirm text="서버에 있는 내 기록과 질문, 주간 요약을 모두 지우고 연결을 끊습니다. 로그인 계정과 Claude 연결, 사용량과 금액, 서버를 운영하는 사람이 만든 백업 파일은 남습니다. 휴대폰의 기록도 함께 지울까요?">
          <View className="flex-1 gap-2">
            <Button label="서버만 지우기" variant="line" disabled={busy} onPress={() => void erase('SERVER')} />
            <Button label="휴대폰의 기록도 지우기" variant="line" disabled={busy} onPress={() => void erase('BOTH')} />
            <Button label={busy ? '지우는 중' : '취소'} disabled={busy} onPress={() => ask(null)} />
          </View>
        </Confirm>
      ) : (
        <View className="mt-4 gap-2">
          <Button label="휴대폰의 기록 모두 지우기" variant="line" onPress={() => ask('PHONE')} />
          {connected ? <Button label="서버의 내 기록 모두 지우기" variant="line" onPress={() => ask('SERVER')} /> : null}
        </View>
      )}
      {connection?.revoked && connection.eraseAsked ? (
        <Txt accessibilityLiveRegion="polite" className="mt-3">
          서버의 기록을 지웠는지 확인하지 못했습니다. 확실히 지우려면 서버에 다시 연결해 한 번 더 지우세요. 휴대폰의 기록은 그대로입니다.
        </Txt>
      ) : message ? (
        <Txt accessibilityLiveRegion="polite" className="mt-3">
          {message}
        </Txt>
      ) : connection !== undefined && !connected ? (
        <Txt className="mt-3 text-muted">서버의 기록은 서버에 연결했을 때 지울 수 있습니다.</Txt>
      ) : null}
    </View>
  );
}

function Confirm({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <View className="mt-4">
      <Txt>{text}</Txt>
      <View className="mt-3 flex-row gap-2">{children}</View>
    </View>
  );
}
