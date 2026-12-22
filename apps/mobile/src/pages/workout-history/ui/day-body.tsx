import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import type { BodyWeight } from '@/entities/body-weight';
import { MEAL_SLOT_LABELS, sumFoods, type DayMeal } from '@/entities/meal';
import { formatKg1, formatVolume } from '@/shared/lib';
import { Txt } from '@/shared/ui';

type Props = { date: string; meals: DayMeal[]; bodyWeight: BodyWeight | null };

const ROW = 'min-h-[56px] flex-row items-center justify-between border-b border-line py-2 active:opacity-60';

function describe(meal: DayMeal): string {
  if (meal.status === 'NONE') return '기록 없음';
  if (meal.status === 'SKIPPED') return '안 먹음';
  const { kcal } = sumFoods(meal.items);
  return meal.items.map((i) => i.name).join(', ') + (kcal > 0 ? ` · ${formatVolume(kcal)}kcal` : '');
}

/** 그날의 체중과 식단. 누르면 그날의 화면이 열려 채우거나 고친다. */
export function DayBody({ date, meals, bodyWeight }: Props) {
  const router = useRouter();
  return (
    <View className="mt-6 border-t border-line px-6">
      <Pressable accessibilityRole="button" className={ROW} onPress={() => router.push({ pathname: '/body-weight', params: { date } })}>
        <Txt className="text-muted">체중</Txt>
        <Txt className={bodyWeight ? 'font-semibold' : 'text-muted'}>{bodyWeight ? `${formatKg1(bodyWeight.weightKg)}kg` : '기록 없음'}</Txt>
      </Pressable>
      {meals.map((m) => (
        <Pressable
          key={m.slot}
          accessibilityRole="button"
          className={ROW}
          onPress={() => router.push({ pathname: '/meals', params: { date, slot: m.slot } })}
        >
          <Txt className="text-muted">{MEAL_SLOT_LABELS[m.slot]}</Txt>
          <Txt numberOfLines={2} className={`ml-6 flex-1 text-right ${m.status === 'NONE' ? 'text-muted' : 'font-semibold'}`}>
            {describe(m)}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}
