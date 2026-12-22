import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { formatKg1 } from '@/shared/lib';
import { BigValue, Button, ValuePicker, type ValueFormat } from '@/shared/ui';

import { prefillBodyWeight, saveBodyWeight } from '../model/log-body-weight';

type Props = {
  date: string;
  isToday: boolean;
  /** 숫자 아래에 놓을 참고 정보 */
  children?: ReactNode;
  onSaved: (undo: () => void) => void;
};

const STEP = 0.1;
const FORMAT: ValueFormat = { step: STEP, min: 1, max: 999, decimals: 1, show: formatKg1 };

export function BodyWeightForm({ date, isToday, children, onSaved }: Props) {
  const [weightKg, setWeightKg] = useState(() => prefillBodyWeight(date));
  const [picking, setPicking] = useState(false);
  const nudge = (delta: number) => setWeightKg(Math.round((weightKg + delta) * 10) / 10);
  return (
    <View className="flex-1 px-6">
      <View className="flex-1 justify-center">
        <BigValue
          text={formatKg1(weightKg)}
          unit="kg"
          label="체중 바꾸기"
          active={picking}
          onPress={() => setPicking(!picking)}
        />
        {children}
      </View>
      {picking ? (
        <ValuePicker
          label="체중"
          value={weightKg}
          format={FORMAT}
          onPick={(v) => {
            setWeightKg(v);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      ) : (
        <View className="gap-2">
          <View className="flex-row gap-2">
            <Button label="−0.1" variant="line" className="min-h-[72px] flex-1" disabled={weightKg - STEP < FORMAT.min} onPress={() => nudge(-STEP)} />
            <Button label="+0.1" variant="line" className="min-h-[72px] flex-1" disabled={weightKg + STEP > FORMAT.max} onPress={() => nudge(STEP)} />
          </View>
          <Button label="저장" variant="solid" onPress={() => onSaved(saveBodyWeight(date, weightKg, isToday ? Date.now() : null))} />
        </View>
      )}
    </View>
  );
}
