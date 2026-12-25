import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';

import { CARDIO_KIND_LABELS, getCardio } from '@/entities/cardio';
import { getDaySessionId, getWorkout } from '@/entities/workout';
import { CardioForm, deleteCardio } from '@/features/log-cardio';
import { formatClock, formatDate, useToday } from '@/shared/lib';
import { Button, Header, Screen, showUndo } from '@/shared/ui';

type Props = {
  /** 고칠 기록 */
  id?: string;
  /** 추가할 날짜. 빼면 오늘 */
  date?: string;
  /** 운동을 끝낸 화면에서 왔으면 그 운동 */
  sessionId?: string;
};

export function CardioPage({ id, date, sessionId }: Props) {
  const router = useRouter();
  const { today } = useToday();
  const [original] = useState(() => (id ? getCardio(id) : null));
  // 운동을 끝낸 뒤 자정이 지났어도 그 운동과 같은 날에 적는다.
  const [sessionDate] = useState(() => (sessionId ? getWorkout(sessionId)?.session.date : undefined));
  const day = original?.date ?? date ?? sessionDate ?? today;
  const daySessionId = useMemo(() => original?.sessionId ?? sessionId ?? getDaySessionId(day), [original, sessionId, day]);

  const leave = (message: string, undo: () => void) => {
    router.back();
    showUndo(message, undo);
  };

  return (
    <Screen>
      <Header
        title={day === today ? '유산소' : `${formatDate(day)} 유산소`}
        onBack={() => router.back()}
        right={original ? <Button label="지우기" onPress={() => leave('유산소 지움', deleteCardio(original.id))} /> : undefined}
      />
      <CardioForm
        date={day}
        original={original}
        daySessionId={daySessionId}
        linked={original ? original.sessionId !== null : sessionId !== undefined}
        onSaved={(undo, { kind, durationSeconds }) =>
          leave(original ? '유산소 고침' : `${CARDIO_KIND_LABELS[kind]} ${formatClock(durationSeconds)} 기록함`, undo)
        }
      />
    </Screen>
  );
}
