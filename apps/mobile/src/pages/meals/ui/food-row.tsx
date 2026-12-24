import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { amountLabel, describeBasis, describeFood, ESTIMATE_TEXTS, estimatedNutrients, estimatesQuery, NUTRIENTS, type MealItem } from '@/entities/meal';
import { connectionQuery } from '@/entities/server-connection';
import { describeWanted, useFillState } from '@/features/estimate-food';
import { Txt } from '@/shared/ui';

/** 등록한 음식. 누르면 고친다. */
export function FoodRow({ item }: { item: MealItem }) {
  const router = useRouter();
  const { data: estimates } = useQuery(estimatesQuery);
  const { data: connection } = useQuery(connectionQuery);
  const { runningId, paused } = useFillState();
  const own = estimates?.find((e) => e.itemId === item.id);
  const filling = own && own.wanted.length > 0 ? describeWanted(own.error, { connected: !!connection && !connection.revoked, running: runningId === item.id, paused }) : null;
  const estimated = estimatedNutrients(item, own).length;
  const mark = estimated === 0 ? null : estimated === NUTRIENTS.filter((key) => item[key] !== null).length ? ESTIMATE_TEXTS.mark : ESTIMATE_TEXTS.partMark;
  const basis = own && estimated > 0 ? describeBasis(amountLabel(item.amount), own) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name} ${describeFood(item)}${mark ? `, ${mark}` : ''}${filling ? `, ${filling}` : ''}, 고치기`}
      onPress={() => router.push({ pathname: '/meals/food', params: { id: item.id } })}
      className="min-h-[64px] flex-row items-center border-b border-line active:opacity-60"
    >
      <View className="flex-1">
        <Txt className="text-lg font-semibold">{item.name}</Txt>
        <Txt className="text-sm text-muted">
          {describeFood(item)}
          {mark ? <Txt className="font-semibold">{` · ${mark}`}</Txt> : null}
        </Txt>
        {basis ? <Txt className="text-sm text-muted">{basis}</Txt> : null}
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
