import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { amountLabel, canFill, describeBasis, describeFood, ESTIMATE_TEXTS, estimatedNutrients, estimatesQuery, NUTRIENTS, wantEstimate, type MealItem } from '@/entities/meal';
import { connectionQuery } from '@/entities/server-connection';
import { describeWanted, fillEstimates, useFillState } from '@/features/estimate-food';
import { LAYOUT } from '@/shared/config';
import { Button, Txt } from '@/shared/ui';

import { listed } from '../lib/listed';

/** 등록한 음식. 누르면 고치고, 빈 값이 있으면 채운다. */
export function FoodRow({ item }: { item: MealItem }) {
  const router = useRouter();
  const { data: estimates } = useQuery(estimatesQuery);
  const { data: connection } = useQuery(connectionQuery);
  const { runningId, paused } = useFillState();
  const own = estimates?.find((e) => e.itemId === item.id);
  const filling = own && own.wanted.length > 0 ? describeWanted(own.error, { connected: !!connection && !connection.revoked, running: runningId === item.id, paused }) : null;
  const fillable = estimates !== undefined && canFill(item, own);
  const estimated = estimatedNutrients(item, own).length;
  const mark = estimated === 0 ? null : estimated === NUTRIENTS.filter((key) => item[key] !== null).length ? ESTIMATE_TEXTS.mark : ESTIMATE_TEXTS.partMark;
  const basis = own && estimated > 0 ? describeBasis(amountLabel(item.amount), LAYOUT.fullNutritionInMeals ? own : { ...own, grams: null }) : null;
  const values = describeFood(listed(item));
  const fill = () => {
    wantEstimate(item);
    void fillEstimates();
  };
  return (
    <View className="min-h-[64px] flex-row items-center border-b border-line">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.name} ${values}${mark ? `, ${mark}` : ''}${filling ? `, ${filling}` : ''}, 고치기`}
        onPress={() => router.push({ pathname: '/meals/food', params: { id: item.id } })}
        className="min-h-[64px] flex-1 flex-row items-center py-3 active:opacity-60"
      >
        <View className="flex-1">
          <Txt className="text-lg font-semibold">{item.name}</Txt>
          <Txt className="text-sm text-muted">
            {values}
            {mark ? ` · ${mark}` : ''}
          </Txt>
          {basis ? <Txt className="text-sm text-muted">{basis}</Txt> : null}
          {filling ? (
            <Txt accessibilityLiveRegion="polite" className="text-sm">
              {filling}
            </Txt>
          ) : null}
        </View>
        {fillable ? null : <Txt className="pl-4">고치기</Txt>}
      </Pressable>
      {fillable ? <Button label={ESTIMATE_TEXTS.fillBlanks} accessibilityLabel={`${item.name} ${ESTIMATE_TEXTS.fillBlanks}`} className="-mr-3" onPress={fill} /> : null}
    </View>
  );
}
