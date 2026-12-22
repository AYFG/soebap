import { useCameraPermissions } from 'expo-camera';
import type { ReactNode } from 'react';
import { Linking, View } from 'react-native';

import { Button } from './button';
import { Txt } from './text';

/** 카메라 권한이 있을 때만 children 을 보여준다. 거절했으면 설정으로 안내한다. */
export function CameraGate({ reason, children }: { reason: string; children: ReactNode }) {
  const [permission, request] = useCameraPermissions();
  if (!permission) return null;
  if (permission.granted) return children;
  return (
    <View className="flex-1 justify-between px-6">
      <View className="flex-1 justify-center">
        <Txt className="text-3xl font-black">카메라 권한이 없습니다</Txt>
        <Txt className="mt-3 text-muted">{reason}</Txt>
      </View>
      {permission.canAskAgain ? (
        <Button label="권한 허용하기" variant="solid" onPress={() => void request()} />
      ) : (
        <Button label="휴대폰 설정 열기" variant="solid" onPress={() => void Linking.openSettings()} />
      )}
    </View>
  );
}
