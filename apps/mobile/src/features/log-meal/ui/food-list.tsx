import { Pressable, View } from 'react-native';

import { describeFood, type Food, type MealItem } from '@/entities/meal';
import { Button, Txt } from '@/shared/ui';

type Props<T> = {
  foods: readonly T[];
  /** 음식 값 뒤에 붙일 말 */
  note: (food: T) => string;
  /** 새로 적으면 'new' */
  onEdit: (index: number | 'new') => void;
  onRemove: (index: number) => void;
};

/** 아직 기록하지 않은 음식 목록. 고치고 빼고 더한다. */
export function FoodList<T extends Food & Pick<MealItem, 'source'>>({ foods, note, onEdit, onRemove }: Props<T>) {
  return (
    <View className="border-t border-line">
      {foods.map((f, i) => (
        <View key={i} className="min-h-[64px] flex-row items-center border-b border-line">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${f.name}, ${describeFood(f)}, 고치기`}
            onPress={() => onEdit(i)}
            className="min-h-[64px] flex-1 justify-center active:opacity-60"
          >
            <Txt className="text-lg font-semibold">{f.name}</Txt>
            <Txt className="text-sm text-muted">
              {describeFood(f)}
              {note(f)}
            </Txt>
          </Pressable>
          <Button label="고치기" accessible={false} importantForAccessibility="no" onPress={() => onEdit(i)} />
          <Button label="빼기" accessibilityLabel={`${f.name} 빼기`} onPress={() => onRemove(i)} />
        </View>
      ))}
      {foods.some((f) => f.source !== 'MANUAL' && f.kcal !== null) ? <Txt className="pt-3 text-sm text-muted">칼로리와 영양소는 추정한 값입니다.</Txt> : null}
      <Button label="음식 추가" variant="line" className="mt-3" onPress={() => onEdit('new')} />
    </View>
  );
}
