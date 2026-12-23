import { useContext, useRef } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from './button';
import { RevealContext, type ViewRef } from './form-scroll';
import { Txt } from './text';
import { ValuePicker, type ValueFormat } from './value-picker';

type ValueRowProps = {
  label: string;
  unit: string;
  value: number | null;
  /** 값이 없을 때 입력 칸에 흐리게 보여줄 예 */
  start: number;
  format: ValueFormat;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (value: number) => void;
};

/** 누르면 아래에 고를 값이 펼쳐지는 한 줄 */
export function ValueRow({ label, unit, value, start, format, open, onOpenChange, onPick }: ValueRowProps) {
  const row = useRef<ViewRef>(null);
  const reveal = useContext(RevealContext);
  const text = value === null ? '입력' : `${format.show(value)}${unit}`;
  return (
    <View ref={row} className="border-b border-line" onLayout={() => row.current && reveal(row.current, open)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} ${text}`}
        accessibilityState={{ expanded: open }}
        onPress={() => onOpenChange(!open)}
        className="min-h-[64px] flex-row items-center justify-between active:opacity-60"
      >
        <Txt className="text-lg">{label}</Txt>
        <Txt className={`text-lg ${value === null ? 'text-muted' : 'font-semibold'}`}>{text}</Txt>
      </Pressable>
      {open ? (
        <View className="pb-3">
          <ValuePicker
            label={label}
            value={value ?? start}
            format={format}
            typing={value === null}
            onPick={(v) => {
              onPick(v);
              onOpenChange(false);
            }}
            onClose={() => onOpenChange(false)}
          />
        </View>
      ) : null}
    </View>
  );
}

type ChoiceRowProps<T extends string> = {
  label: string;
  options: readonly (readonly [value: T, label: string])[];
  value: T | null;
  onChange: (value: T) => void;
};

/** 몇 가지 가운데 하나를 고르는 한 줄 */
export function ChoiceRow<T extends string>({ label, options, value, onChange }: ChoiceRowProps<T>) {
  return (
    <View className="min-h-[64px] flex-row items-center justify-between border-b border-line py-2">
      <Txt className="text-lg">{label}</Txt>
      <View className="flex-row gap-2">
        {options.map(([v, text]) => (
          <Button key={v} label={text} variant="line" selected={v === value} onPress={() => onChange(v)} />
        ))}
      </View>
    </View>
  );
}
