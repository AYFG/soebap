import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { nearbyValues } from '@/entities/workout-set';
import { colors, fonts } from '@/shared/config';
import { formatWeight } from '@/shared/lib';
import { Button } from '@/shared/ui';

type Props = {
  field: 'weight' | 'reps';
  value: number;
  step: number;
  /** 맨몸 종목은 체중에 더한 무게라 음수도 쓴다. */
  signed: boolean;
  onColor?: boolean;
  onPick: (value: number) => void;
  onClose: () => void;
};

const MAX = { weight: 999, reps: 200 } as const;

export function ValuePicker({ field, value, step, signed, onColor, onPick, onClose }: Props) {
  const [text, setText] = useState<string | null>(null);
  const min = field === 'reps' ? 1 : signed ? -MAX.weight : 0;
  const format = (v: number) => (field === 'reps' ? String(v) : formatWeight(v, signed));

  if (text === null) {
    return (
      <View>
        <View className="-mx-1 flex-row flex-wrap">
          {nearbyValues(value, step, min).map((v) => (
            <View key={v} className="w-1/4 p-1">
              <Button label={format(v)} variant="line" onColor={onColor} className="min-h-[56px]" onPress={() => onPick(v)} />
            </View>
          ))}
        </View>
        <View className="-mx-3 flex-row justify-between">
          <Button label="직접 입력" onColor={onColor} onPress={() => setText('')} />
          <Button label="닫기" onColor={onColor} onPress={onClose} />
        </View>
      </View>
    );
  }

  const parsed = Number(text.replace(',', '.').replace('−', '-'));
  const valid =
    text.trim() !== '' &&
    Number.isFinite(parsed) &&
    parsed >= min &&
    parsed <= MAX[field] &&
    (field === 'weight' || Number.isInteger(parsed));
  const submit = () => valid && onPick(field === 'weight' ? Math.round(parsed * 100) / 100 : parsed);
  return (
    <View className="gap-2">
      <View className={`flex-row items-center border-b ${onColor ? 'border-ink' : 'border-line'}`}>
        {signed && field === 'weight' ? (
          <Button
            label="+/−"
            accessibilityLabel="부호 바꾸기"
            onColor={onColor}
            onPress={() => setText(text.startsWith('−') ? text.slice(1) : `−${text}`)}
          />
        ) : null}
        <TextInput
          autoFocus
          accessibilityLabel={field === 'weight' ? '무게' : '횟수'}
          keyboardType={field === 'weight' ? 'decimal-pad' : 'number-pad'}
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          placeholder={format(value)}
          placeholderTextColor={onColor ? colors.restDoneText : colors.muted}
          selectionColor={colors.ink}
          style={{ flex: 1, minHeight: 56, fontSize: 28, fontFamily: fonts.semibold, color: colors.ink }}
        />
      </View>
      <View className="flex-row justify-between">
        <Button label="닫기" onColor={onColor} onPress={onClose} />
        <Button label="확인" variant="solid" disabled={!valid} className="min-w-[120px]" onPress={submit} />
      </View>
    </View>
  );
}
