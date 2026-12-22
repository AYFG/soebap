import { useRouter } from 'expo-router';

import { addRoutineExercises, createRoutine } from '@/entities/routine';
import { transact } from '@/shared/db';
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
          const id = transact(() => {
            const created = createRoutine();
            addRoutineExercises(created, exerciseIds);
            return created;
          });
          router.replace({ pathname: '/routines/[id]', params: { id } });
        }}
      />
    </Screen>
  );
}
