import { useRouter } from 'expo-router';

import { createRoutine } from '@/entities/routine';
import { Screen } from '@/shared/ui';
import { ExercisePicker } from '@/widgets/exercise-picker';

const NONE: string[] = [];

/** 종목을 고르면 그때 루틴을 만든다. 그냥 나가면 아무것도 남지 않는다. */
export function NewRoutinePage() {
  const router = useRouter();
  return (
    <Screen>
      <ExercisePicker
        title="루틴 만들기"
        excludeIds={NONE}
        onCancel={() => router.back()}
        onDone={(exerciseIds) => {
          router.replace({ pathname: '/routines/[id]', params: { id: createRoutine(exerciseIds) } });
        }}
      />
    </Screen>
  );
}
