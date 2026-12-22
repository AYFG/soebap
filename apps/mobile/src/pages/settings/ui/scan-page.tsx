import { CameraView } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { parsePairLink } from '@/entities/server-connection';
import { CameraGate, Header, Screen, Txt } from '@/shared/ui';

export function ScanPage() {
  const router = useRouter();
  const done = useRef(false);
  const [wrong, setWrong] = useState(false);

  const read = (data: string) => {
    if (done.current) return;
    const link = parsePairLink(data, __DEV__);
    setWrong(!link);
    if (!link) return;
    done.current = true;
    router.replace({ pathname: '/pair', params: link });
  };

  return (
    <Screen>
      <Header title="QR 찍기" onBack={() => router.back()} />
      <CameraGate reason="서버 연결 화면의 QR을 읽는 데 씁니다.">
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => read(data)}
        />
        <View className="px-6 py-5">
          <Txt accessibilityLiveRegion="polite" className="text-lg">
            {wrong ? '쇠밥 서버의 QR이 아닙니다' : '서버 연결 화면의 QR을 비추세요'}
          </Txt>
        </View>
      </CameraGate>
    </Screen>
  );
}
