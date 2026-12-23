import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { bodyWeightQuery } from '@/entities/body-weight';
import { goalQuery } from '@/entities/goal';
import { BodyWeightForm, removeBodyWeight } from '@/features/log-body-weight';
import { formatDate, formatKg1, localDate } from '@/shared/lib';
import { Button, Header, Screen, showUndo, Txt } from '@/shared/ui';

/** 체중을 적는다. date 를 빼면 오늘 */
export function BodyWeightPage({ date }: { date?: string }) {
  const router = useRouter();
  const [today] = useState(() => localDate(Date.now()));
  const day = date ?? today;
  const { data } = useQuery(bodyWeightQuery(day));
  const { data: goal } = useQuery(goalQuery(day));

  const leave = (message: string, undo: () => void) => {
    router.back();
    showUndo(message, undo);
  };

  return (
    <Screen>
      <Header
        title={day === today ? '체중' : `${formatDate(day)} 체중`}
        onBack={() => router.back()}
        right={
          data?.record ? <Button label="지우기" onPress={() => leave('체중 지움', removeBodyWeight(day))} /> : undefined
        }
      />
      <BodyWeightForm
        date={day}
        isToday={day === today}
        onSaved={(undo) => leave(data?.record ? '체중 고침' : '체중 기록함', undo)}
      >
        <View className="mt-6 gap-1">
          <Txt className="text-lg text-muted">
            {data?.averageKg == null ? '최근 7일 기록 없음' : `7일 평균 ${formatKg1(data.averageKg)}kg`}
          </Txt>
          {goal?.targetWeightKg != null ? <Txt className="text-lg text-muted">{`목표 ${formatKg1(goal.targetWeightKg)}kg`}</Txt> : null}
        </View>
      </BodyWeightForm>
    </Screen>
  );
}
