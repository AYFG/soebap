import { useLocalSearchParams } from 'expo-router';

import { PairPage } from '@/pages/settings';

// 휴대폰의 카메라 앱으로 QR 을 찍어도 이 화면이 열린다: soebap://pair?url=…&code=…
export default function PairRoute() {
  const { url, code } = useLocalSearchParams<{ url?: string; code?: string }>();
  return <PairPage url={url ?? ''} code={code ?? ''} />;
}
