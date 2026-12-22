import { useRouter } from 'expo-router';
import { useState } from 'react';

import { getCardio } from '@/entities/cardio';
import { getDaySessionId } from '@/entities/workout';
import { CardioForm, deleteCardio } from '@/features/log-cardio';
import { formatDate, localDate } from '@/shared/lib';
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
  const [today] = useState(() => localDate(Date.now()));
  const [original] = useState(() => (id ? getCardio(id) : null));
  const day = original?.date ?? date ?? today;
  const [daySessionId] = useState(() => original?.sessionId ?? sessionId ?? getDaySessionId(day));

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
        onSaved={(undo) => leave(original ? '유산소 고침' : '유산소 기록함', undo)}
      />
    </Screen>
  );
}
