import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { describeError, normalizeCode, normalizeServerUrl } from '@/entities/server-connection';
import { pairServer } from '@/features/pair-server';
import { upload } from '@/features/upload-changes';
import { Button, Header, Screen, Txt } from '@/shared/ui';

/** QR 이나 링크로 열려도 바로 연결하지 않는다. 주소를 보고 직접 눌러야 이어진다. */
export function PairPage({ url: rawUrl, code: rawCode }: { url: string; code: string }) {
  const router = useRouter();
  const url = normalizeServerUrl(rawUrl, __DEV__);
  const code = normalizeCode(rawCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => router.dismissTo('/settings/server');

  const connect = async () => {
    if (!url || busy) return;
    setBusy(true);
    setError(null);
    try {
      await pairServer({ url, code }, (Constants.deviceName ?? '내 휴대폰').slice(0, 100));
      close();
      void upload({ retryRejected: true });
    } catch (e) {
      setError(describeError(e));
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title="서버 연결" onBack={close} />
      {url && code ? (
        <>
          <ScrollView className="flex-1 px-6">
            <Txt className="pt-6 text-muted">연결할 서버</Txt>
            <Txt className="mt-1 text-2xl font-black">{url.replace(/^https:\/\//i, '')}</Txt>
            <Txt className="mt-8 text-lg font-semibold">연결하면</Txt>
            <Txt className="mt-2">이 휴대폰에 있는 기록을 모두 이 서버에 올립니다. 전에 서버에서 지운 기록도 휴대폰에 있으면 다시 올라갑니다. 내 서버의 주소가 맞는지 확인하세요.</Txt>
            <Txt className="mt-3">확인하지 않은 음식 사진은 이 서버를 거쳐 Claude API로 보내 음식을 찾습니다. 위치 정보는 빼고 보내며, 서버는 사진을 보관하지 않습니다.</Txt>
            <Txt className="mt-3">음식의 이름과 중량을 적으면 칼로리와 영양소를 추정하려고 이 서버를 거쳐 Claude API로 보냅니다.</Txt>
            <Txt className="mt-3">이전에 연결한 휴대폰은 끊깁니다. 그 휴대폰에서 아직 올리지 않은 기록과 음식 사진은 가져올 수 없습니다.</Txt>
          </ScrollView>
          <View className="px-6 pb-4">
            {error ? (
              <Txt accessibilityLiveRegion="polite" className="mb-4">
                {error}
              </Txt>
            ) : null}
            <Button label={busy ? '연결하는 중' : '연결하기'} variant="solid" disabled={busy} onPress={() => void connect()} />
          </View>
        </>
      ) : (
        <Txt className="px-6 pt-6 text-lg">주소나 코드가 올바르지 않습니다. 서버의 연결 화면에서 새 QR을 만들어 다시 찍으세요.</Txt>
      )}
    </Screen>
  );
}
