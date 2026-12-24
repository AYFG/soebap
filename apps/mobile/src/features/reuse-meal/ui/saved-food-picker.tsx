import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { amountLabel, savedFoodsQuery, type Food, type SavedFood } from '@/entities/meal';
import { Button, Txt } from '@/shared/ui';

const label = (f: Food) => [f.name, amountLabel(f.amount), f.kcal === null ? null : `${f.kcal}kcal`].filter(Boolean).join(' ');

/** 자주 먹는 메뉴. 한 번 누르면 고른 것이다. */
export function SavedFoodPicker({ onPick }: { onPick: (food: SavedFood) => void }) {
  const { data: foods = [] } = useQuery(savedFoodsQuery);
  if (foods.length === 0) return null;
  return (
    <View>
      <Txt className="pb-2 text-muted">자주 먹는 메뉴</Txt>
      <View className="flex-row flex-wrap gap-2">
        {foods.map((f) => (
          <Button key={f.id} label={label(f)} accessibilityLabel={`${f.name} 기록`} variant="line" onPress={() => onPick(f)} />
        ))}
      </View>
    </View>
  );
}
