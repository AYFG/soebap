import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import type { BodyWeight } from '@/entities/body-weight';
import { describeMeal, describeNutrition, estimatesQuery, MEAL_SLOT_LABELS, sumFoods, totalNotes, type DayMeal } from '@/entities/meal';
import { savedPhotosQuery } from '@/entities/meal-photo';
import { formatKg1 } from '@/shared/lib';
import { Txt } from '@/shared/ui';
import { PhotoThumb } from '@/widgets/photo-thumb';

type Props = { date: string; meals: DayMeal[]; bodyWeight: BodyWeight | null };

const ROW = 'min-h-[56px] flex-row items-center justify-between py-2 active:opacity-60';

/** 그날의 체중과 식단. 누르면 그날의 화면이 열려 채우거나 고친다. */
export function DayBody({ date, meals, bodyWeight }: Props) {
  const router = useRouter();
  const foods = meals.flatMap((m) => m.items);
  const sum = sumFoods(foods);
  const total = [describeNutrition({ ...sum, carbsG: null, fatG: null }), describeNutrition({ ...sum, kcal: null, proteinG: null })].filter(Boolean).join('\n');
  const { data: estimates = [] } = useQuery(estimatesQuery);
  const { data: photos = [] } = useQuery(savedPhotosQuery(date));
  return (
    <View className="mt-6 border-t border-line px-6">
      <Pressable accessibilityRole="button" className={`${ROW} border-b border-line`} onPress={() => router.push({ pathname: '/body-weight', params: { date } })}>
        <Txt className="text-muted">체중</Txt>
        <Txt className={bodyWeight ? 'font-semibold' : 'text-muted'}>{bodyWeight ? `${formatKg1(bodyWeight.weightKg)}kg` : '기록 없음'}</Txt>
      </Pressable>
      {meals.map((m) => {
        const nutrients = describeNutrition({ ...sumFoods(m.items), kcal: null });
        const own = photos.filter((p) => p.slot === m.slot);
        return (
          <View key={m.slot} className="border-b border-line">
            <Pressable accessibilityRole="button" className={ROW} onPress={() => router.push({ pathname: '/meals', params: { date, slot: m.slot } })}>
              <Txt className="text-muted">{MEAL_SLOT_LABELS[m.slot]}</Txt>
              <Txt numberOfLines={2} className={`ml-6 flex-1 text-right ${m.status === 'NONE' ? 'text-muted' : 'font-semibold'}`}>
                {describeMeal(m)}
              </Txt>
            </Pressable>
            {nutrients ? <Txt className="-mt-1 pb-3 text-right text-sm text-muted">{nutrients}</Txt> : null}
            {own.length > 0 ? (
              <View className="flex-row flex-wrap justify-end gap-2 pb-3">
                {own.map((p) => (
                  <PhotoThumb key={p.id} photo={p} />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
      {total ? (
        <View className="border-b border-line py-4">
          <View className="flex-row justify-between">
            <Txt className="text-muted">식단 합계</Txt>
            <Txt className="ml-6 flex-1 text-right font-semibold">{total}</Txt>
          </View>
          {totalNotes(foods, estimates).map((note) => (
            <Txt key={note} className="text-right text-sm text-muted">
              {note}
            </Txt>
          ))}
        </View>
      ) : null}
    </View>
  );
}
