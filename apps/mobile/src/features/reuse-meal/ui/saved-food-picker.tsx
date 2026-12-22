import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { amountLabel, savedFoodsQuery, setSavedFoodDeleted, type Food } from '@/entities/meal';
import { Button, showUndo, Txt } from '@/shared/ui';

const label = (f: Food) => `${f.name} ${amountLabel(f.amount)}${f.kcal === null ? '' : ` ${f.kcal}kcal`}`;

/** 자주 먹는 메뉴. 한 번 누르면 고른 것이다. */
export function SavedFoodPicker({ onPick }: { onPick: (food: Food) => void }) {
  const { data: foods = [] } = useQuery(savedFoodsQuery);
  const [removing, setRemoving] = useState(false);
  if (foods.length === 0) return null;
  return (
    <View>
      <View className="flex-row items-center justify-between">
        <Txt className="text-muted">{removing ? '뺄 메뉴를 누르세요' : '자주 먹는 메뉴'}</Txt>
        <Button label={removing ? '끝' : '메뉴 빼기'} className="-mr-3" onPress={() => setRemoving(!removing)} />
      </View>
      <View className="flex-row flex-wrap gap-2">
        {foods.map((f) => (
          <Button
            key={f.id}
            label={removing ? `${f.name} ×` : label(f)}
            accessibilityLabel={removing ? `${f.name} 메뉴에서 빼기` : `${f.name} 기록`}
            variant="line"
            onPress={() => {
              if (!removing) return onPick({ name: f.name, amount: f.amount, kcal: f.kcal, proteinG: f.proteinG });
              setSavedFoodDeleted(f.id, true);
              showUndo(`${f.name} 메뉴에서 뺌`, () => setSavedFoodDeleted(f.id, false));
            }}
          />
        ))}
      </View>
    </View>
  );
}
