import { useRouter } from 'expo-router';

import { startFreeWorkout } from '@/features/start-workout';
import { requestNotificationPermission } from '@/shared/notifications';
import { Screen } from '@/shared/ui';
import { ExercisePicker } from '@/widgets/exercise-picker';

const NONE: string[] = [];

/** 루틴 없이 종목을 골라 운동을 시작한다. 그냥 나가면 아무것도 남지 않는다. */
export function FreeWorkoutPage() {
  const router = useRouter();
  return (
    <Screen>
      <ExercisePicker
        title="자유 운동"
        excludeIds={NONE}
        onCancel={() => router.back()}
        onDone={(exerciseIds) => {
          startFreeWorkout(exerciseIds);
          router.replace('/workout');
          void requestNotificationPermission();
        }}
      />
    </Screen>
  );
}
