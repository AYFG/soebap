import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { amountLabel, changeAmount, FOOD_AMOUNTS, saveFood, type Food } from '@/entities/meal';
import { Button, TextField, Txt } from '@/shared/ui';

type Props = {
  initial: Food | null;
  submitLabel: string;
  onSubmit: (food: Food) => void;
};

/** 빈 칸은 모르는 것(null), 읽을 수 없거나 범위를 벗어나면 undefined */
function parseOptional(text: string, max: number, decimals: 0 | 1): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > max) return undefined;
  return Number(n.toFixed(decimals));
}

const text = (n: number | null) => (n === null ? '' : String(n));

/** 음식 이름과 양. 칼로리와 단백질은 몰라도 된다. */
export function FoodForm({ initial, submitLabel, onSubmit }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(initial?.amount ?? '1인분');
  const [kcalText, setKcalText] = useState(text(initial?.kcal ?? null));
  const [proteinText, setProteinText] = useState(text(initial?.proteinG ?? null));
  const [toMenu, setToMenu] = useState(false);

  const kcal = parseOptional(kcalText, 20_000, 0);
  const proteinG = parseOptional(proteinText, 999.9, 1);
  const food: Food | null = name.trim() && kcal !== undefined && proteinG !== undefined ? { name: name.trim(), amount, kcal, proteinG } : null;
  const amounts = initial && !FOOD_AMOUNTS.some((a) => a === initial.amount) ? [initial.amount, ...FOOD_AMOUNTS] : FOOD_AMOUNTS;

  const pickAmount = (next: string) => {
    const changed = changeAmount({ amount, kcal: kcal ?? null, proteinG: proteinG ?? null }, next);
    setAmount(next);
    if (kcal != null) setKcalText(text(changed.kcal));
    if (proteinG != null) setProteinText(text(changed.proteinG));
  };

  const submit = () => {
    if (!food) return;
    if (toMenu) saveFood(food);
    onSubmit(food);
  };

  return (
    <View className="flex-1">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16, gap: 20 }} keyboardShouldPersistTaps="handled">
        <TextField label="음식 이름" value={name} autoFocus={!initial} maxLength={100} onChange={setName} />
        <View>
          <Txt className="mb-2 text-sm text-muted">양</Txt>
          <View className="flex-row flex-wrap gap-2">
            {amounts.map((a) => (
              <Button key={a} label={amountLabel(a)} variant="line" selected={a === amount} className={amounts.length > 4 ? '' : 'flex-1'} onPress={() => pickAmount(a)} />
            ))}
          </View>
        </View>
        <View className="flex-row gap-6">
          <View className="flex-1">
            <TextField label="칼로리 (선택)" unit="kcal" keyboardType="number-pad" maxLength={5} value={kcalText} onChange={setKcalText} />
          </View>
          <View className="flex-1">
            <TextField label="단백질 (선택)" unit="g" keyboardType="decimal-pad" maxLength={5} value={proteinText} onChange={setProteinText} />
          </View>
        </View>
        <Button
          label="자주 먹는 메뉴에도 넣기"
          accessibilityRole="switch"
          accessibilityState={{ checked: toMenu }}
          variant="line"
          selected={toMenu}
          className="self-start"
          onPress={() => setToMenu(!toMenu)}
        />
      </ScrollView>
      <View className="px-6 pt-2">
        <Button label={submitLabel} variant="solid" disabled={!food} onPress={submit} />
      </View>
    </View>
  );
}
