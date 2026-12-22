import { View } from 'react-native';

import { Button } from './button';
import { Txt } from './text';

type Props = {
  label: string;
  value: number;
  step: number;
  min: number;
  max: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
};

export function Stepper({ label, value, step, min, max, format = String, onChange }: Props) {
  return (
    <View className="flex-row items-center justify-between">
      <Txt className="text-muted">{label}</Txt>
      <View className="flex-row items-center">
        <Button
          label="−"
          accessibilityLabel={`${label} 줄이기`}
          disabled={value - step < min}
          onPress={() => onChange(value - step)}
        />
        <Txt className="min-w-[72px] text-center font-semibold">{format(value)}</Txt>
        <Button
          label="+"
          accessibilityLabel={`${label} 늘리기`}
          disabled={value + step > max}
          onPress={() => onChange(value + step)}
        />
      </View>
    </View>
  );
}
