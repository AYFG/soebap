import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { describeFood, wantedEstimatesQuery, type MealItem } from '@/entities/meal';
import { connectionQuery } from '@/entities/server-connection';
import { describeWanted, useFillState } from '@/features/estimate-food';
import { Txt } from '@/shared/ui';

/** 등록한 음식. 누르면 고친다. */
export function FoodRow({ item }: { item: MealItem }) {
  const router = useRouter();
  const { data: wanted } = useQuery(wantedEstimatesQuery);
  const { data: connection } = useQuery(connectionQuery);
  const { runningId, paused } = useFillState();
  const own = wanted?.find((w) => w.itemId === item.id);
  const filling = own ? describeWanted(own.error, { connected: !!connection && !connection.revoked, running: runningId === item.id, paused }) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name} ${describeFood(item)}${filling ? `, ${filling}` : ''}, 고치기`}
      onPress={() => router.push({ pathname: '/meals/food', params: { id: item.id } })}
      className="min-h-[64px] flex-row items-center border-b border-line active:opacity-60"
    >
      <View className="flex-1">
        <Txt className="text-lg font-semibold">{item.name}</Txt>
        <Txt className="text-sm text-muted">
          {describeFood(item)}
          {item.source === 'AI' && item.kcal !== null ? ' · 추정' : ''}
        </Txt>
        {filling ? (
          <Txt accessibilityLiveRegion="polite" className="text-sm">
            {filling}
          </Txt>
        ) : null}
      </View>
      <Txt className="pl-4">고치기</Txt>
    </Pressable>
  );
}
