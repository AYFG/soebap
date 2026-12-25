import { View } from 'react-native';

import { addDays, formatDate } from '@/shared/lib';
import { Button, Txt } from '@/shared/ui';

type Props = { date: string; today: string; onChange: (date: string) => void };

/** 날짜를 하루씩 옮긴다. 오늘 이후로는 가지 않는다. */
export function DayRow({ date, today, onChange }: Props) {
  return (
    <View className="-mx-3 flex-row items-center justify-between">
      <Button label="전날" onPress={() => onChange(addDays(date, -1))} />
      <Txt className="flex-shrink text-center font-semibold">{date === today ? '오늘' : formatDate(date)}</Txt>
      <Button label="다음 날" disabled={date >= today} onPress={() => onChange(addDays(date, 1))} />
    </View>
  );
}
