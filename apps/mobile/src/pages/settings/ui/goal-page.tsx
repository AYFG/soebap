import { useRouter } from 'expo-router';
import { useState } from 'react';

import { getBodyWeightAverage } from '@/entities/body-weight';
import { getGoal } from '@/entities/goal';
import { GoalForm } from '@/features/set-goal';
import { localDate } from '@/shared/lib';
import { Header, Screen, showUndo } from '@/shared/ui';

export function GoalPage() {
  const router = useRouter();
  // 고치는 동안 바뀌지 않게 열 때 한 번만 읽는다.
  const [start] = useState(() => {
    const today = localDate(Date.now());
    return { today, goal: getGoal(today), weightKg: getBodyWeightAverage(today) };
  });
  return (
    <Screen>
      <Header title="목표" onBack={() => router.back()} />
      <GoalForm
        {...start}
        onSaved={(undo) => {
          router.back();
          showUndo('목표 저장함', undo);
        }}
      />
    </Screen>
  );
}
