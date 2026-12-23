import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { getExercise } from '@/entities/exercise';
import { ExerciseForm, hideExercise, planHide } from '@/features/edit-exercise';
import { routineLetter } from '@/shared/lib';
import { Button, Header, Screen, showUndo, Txt } from '@/shared/ui';

const names = (routines: { position: number; name: string }[]) => routines.map((r) => `${routineLetter(r.position)} ${r.name}`).join(', ');

export function ExerciseEditPage({ id }: { id: string }) {
  const router = useRouter();
  // 고치는 동안 바뀌지 않게 열 때 한 번만 읽는다.
  const [exercise] = useState(() => getExercise(id));
  const [plan, setPlan] = useState<ReturnType<typeof planHide> | null>(null);

  const leave = (message: string, undo: () => void) => {
    router.back();
    showUndo(message, undo);
  };
  const hide = () => leave(`${exercise.name} 숨김`, hideExercise(id));
  const askHide = () => {
    const next = planHide(id);
    if (next.routines.length === 0) hide();
    else setPlan(next);
  };

  return (
    <Screen>
      <Header title="종목 고치기" onBack={() => router.back()} />
      <ExerciseForm exercise={exercise} onSaved={(undo) => leave('종목 고침', undo)}>
        <View className="mt-6">
          {plan === null ? (
            <Button label="종목 숨기기" className="-ml-3 self-start" onPress={askHide} />
          ) : plan.onlyIn.length > 0 ? (
            <Txt>{`루틴 ${names(plan.onlyIn)}에 이 종목만 있어 숨길 수 없습니다. 루틴에 다른 종목을 넣거나 루틴을 지운 뒤 숨기세요.`}</Txt>
          ) : (
            <>
              <Txt>{`루틴 ${names(plan.routines)}에서도 빠집니다.`}</Txt>
              <View className="-ml-3 flex-row">
                <Button label="숨기기" onPress={hide} />
                <Button label="취소" onPress={() => setPlan(null)} />
              </View>
            </>
          )}
          <Txt className="mt-1 text-sm text-muted">숨기면 고르는 목록에서 사라집니다. 지난 기록은 그대로이고, 종목 목록 맨 아래에서 다시 꺼낼 수 있습니다.</Txt>
        </View>
      </ExerciseForm>
    </Screen>
  );
}
