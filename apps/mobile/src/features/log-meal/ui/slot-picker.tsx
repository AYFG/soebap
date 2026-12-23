import { View } from 'react-native';

import { MEAL_SLOT_LABELS, MEAL_SLOTS, type MealSlot } from '@/entities/meal';
import { Button } from '@/shared/ui';

export function SlotPicker({ value, onChange }: { value: MealSlot | null; onChange: (slot: MealSlot) => void }) {
  return (
    <View className="flex-row gap-2">
      {MEAL_SLOTS.map((s) => (
        <Button key={s} label={MEAL_SLOT_LABELS[s]} variant="line" selected={s === value} className="flex-1 px-0" onPress={() => onChange(s)} />
      ))}
    </View>
  );
}
