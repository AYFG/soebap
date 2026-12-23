import { View } from 'react-native';

import type { MealSlot } from '@/entities/meal';
import { addDays, formatDate } from '@/shared/lib';
import { Button, Txt } from '@/shared/ui';

import { SlotPicker } from './slot-picker';

type Place<S> = { date: string; slot: S };

type Props<S> = { value: Place<S>; today: string; onChange: (place: Place<S | MealSlot>) => void };

/** 음식을 적은 날짜와 끼니. 바꾸고 저장하면 그리로 옮긴다. */
export function MealPlace<S extends MealSlot | null>({ value, today, onChange }: Props<S>) {
  const move = (days: number) => onChange({ ...value, date: addDays(value.date, days) });
  return (
    <View>
      <Txt className="text-sm text-muted">날짜와 끼니</Txt>
      <View className="-mx-3 flex-row items-center justify-between">
        <Button label="전날" onPress={() => move(-1)} />
        <Txt className="font-semibold">{value.date === today ? '오늘' : formatDate(value.date)}</Txt>
        <Button label="다음 날" disabled={value.date >= today} onPress={() => move(1)} />
      </View>
      <SlotPicker value={value.slot} onChange={(slot) => onChange({ ...value, slot })} />
    </View>
  );
}
