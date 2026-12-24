import { CameraView } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { MEAL_SLOT_LABELS, slotAt, type MealSlot } from '@/entities/meal';
import { SlotPicker } from '@/features/log-meal';
import { capturedPhoto, queuePhotos } from '@/features/queue-meal-photo';
import { useToday } from '@/shared/lib';
import { CameraGate, Header, Screen, showUndo, Txt } from '@/shared/ui';

/** 찍으면 바로 끝난다. 분석이나 확인을 기다리지 않는다. */
export function MealCameraPage({ slot }: { slot?: MealSlot }) {
  const router = useRouter();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { today, since } = useToday();
  const [openedOn] = useState(today);
  const [picked, setPicked] = useState(slot);
  const target = picked && today === openedOn ? picked : slotAt(since);

  const take = async () => {
    if (!camera.current || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { uri } = await camera.current.takePictureAsync({ quality: 0.8 });
      const undo = queuePhotos([capturedPhoto(uri, target)]);
      router.back();
      showUndo(`${MEAL_SLOT_LABELS[target]} 사진 저장함`, undo);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title={`${MEAL_SLOT_LABELS[target]} 사진`} onBack={() => router.back()} />
      <CameraGate reason="음식 사진을 찍는 데 씁니다. 사진은 이 휴대폰에만 보관하고, 서버에 연결했으면 음식을 찾을 때만 보냅니다.">
        <View className="px-6 pb-3">
          <SlotPicker value={target} onChange={setPicked} />
        </View>
        <CameraView ref={camera} style={{ flex: 1 }} facing="back" onCameraReady={() => setReady(true)} />
        <View className="items-center py-4">
          {failed ? <Txt className="mb-2 text-muted">찍지 못했습니다. 다시 눌러 주세요.</Txt> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="찍기"
            disabled={!ready || busy}
            onPress={() => void take()}
            className={`h-20 w-20 items-center justify-center rounded-full border-4 border-ink active:opacity-60 ${ready && !busy ? '' : 'opacity-40'}`}
          >
            <View className="h-14 w-14 rounded-full bg-ink" />
          </Pressable>
        </View>
      </CameraGate>
    </Screen>
  );
}
