import { View } from 'react-native';

import type { MealSlot } from '@/entities/meal';
import { Txt } from '@/shared/ui';

import { DayRow } from './day-row';
import { SlotPicker } from './slot-picker';

type Place<S> = { date: string; slot: S };

type Props<S> = { value: Place<S>; today: string; onChange: (place: Place<S | MealSlot>) => void };

/** 음식을 적은 날짜와 끼니. 바꾸고 저장하면 그리로 옮긴다. */
export function MealPlace<S extends MealSlot | null>({ value, today, onChange }: Props<S>) {
  return (
    <View>
      <Txt className="text-sm text-muted">날짜와 끼니</Txt>
      <DayRow date={value.date} today={today} onChange={(date) => onChange({ ...value, date })} />
      <SlotPicker value={value.slot} onChange={(slot) => onChange({ ...value, slot })} />
    </View>
  );
}
