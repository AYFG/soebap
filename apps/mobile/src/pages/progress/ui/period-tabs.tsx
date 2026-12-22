import { View } from 'react-native';

import { Button } from '@/shared/ui';

import { PERIODS, type PeriodDays } from '../model/series';

export function PeriodTabs({ value, onChange }: { value: PeriodDays; onChange: (days: PeriodDays) => void }) {
  return (
    <View className="flex-row gap-2">
      {PERIODS.map((p) => (
        <Button key={p.days} label={p.label} variant="line" selected={p.days === value} className="flex-1" onPress={() => onChange(p.days)} />
      ))}
    </View>
  );
}
