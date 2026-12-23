import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { describeFood, type MealItem } from '@/entities/meal';
import { Txt } from '@/shared/ui';

/** 등록한 음식. 누르면 고친다. */
export function FoodRow({ item }: { item: MealItem }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name} ${describeFood(item)}, 고치기`}
      onPress={() => router.push({ pathname: '/meals/food', params: { id: item.id } })}
      className="min-h-[64px] flex-row items-center border-b border-line active:opacity-60"
    >
      <View className="flex-1">
        <Txt className="text-lg font-semibold">{item.name}</Txt>
        <Txt className="text-sm text-muted">
          {describeFood(item)}
          {item.source === 'AI' && item.kcal !== null ? ' · 추정' : ''}
        </Txt>
      </View>
      <Txt className="pl-4">고치기</Txt>
    </Pressable>
  );
}
