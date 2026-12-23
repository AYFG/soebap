import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { colors, fonts } from '@/shared/config';
import { formatClock, nearbyValues } from '@/shared/lib';

import { Button } from './button';

export type ValueFormat = {
  step: number;
  min: number;
  max: number;
  /** 직접 입력할 때 받는 소수 자리. clock 이면 숫자를 오른쪽부터 초, 분, 시간으로 읽는다. */
  decimals: number | 'clock';
  show: (value: number) => string;
};

type Props = {
  label: string;
  value: number;
  format: ValueFormat;
  onColor?: boolean;
  /** 아직 값이 없어 고를 기준이 없을 때. 바로 직접 입력을 연다. */
  typing?: boolean;
  onPick: (value: number) => void;
  onClose: () => void;
};

/** '3230' → 32분 30초 */
const clockSeconds = (digits: string) => {
  const n = Number(digits.replace(/\D/g, '').slice(-6));
  return Math.floor(n / 10000) * 3600 + (Math.floor(n / 100) % 100) * 60 + (n % 100);
};

const parse = (text: string, decimals: ValueFormat['decimals']): number =>
  decimals === 'clock' ? clockSeconds(text) : Number(text.replace(',', '.').replace('−', '-'));

/** 가까운 값 8개에서 고르거나 직접 입력한다. */
export function ValuePicker({ label, value, format, onColor, typing, onPick, onClose }: Props) {
  const [text, setText] = useState<string | null>(typing ? '' : null);
  const { step, min, max, decimals, show } = format;

  if (text === null) {
    return (
      <View>
        <View className="-mx-1 flex-row flex-wrap">
          {nearbyValues(value, step, min, max).map((v) => (
            <View key={v} className="w-1/4 p-1">
              <Button label={show(v)} variant="line" onColor={onColor} className="min-h-[56px]" onPress={() => onPick(v)} />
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

  const parsed = parse(text, decimals);
  const valid = text.trim() !== '' && Number.isFinite(parsed) && parsed >= min && parsed <= max && (decimals !== 0 || Number.isInteger(parsed));
  const submit = () => {
    if (valid) onPick(typeof decimals === 'number' ? Number(parsed.toFixed(decimals)) : parsed);
  };
  return (
    <View className="gap-2">
      <View className={`flex-row items-center border-b ${onColor ? 'border-ink' : 'border-line'}`}>
        {min < 0 ? (
          <Button
            label="+/−"
            accessibilityLabel="부호 바꾸기"
            onColor={onColor}
            onPress={() => setText(/^[−-]/.test(text) ? text.slice(1) : `−${text}`)}
          />
        ) : null}
        <TextInput
          autoFocus
          accessibilityLabel={label}
          keyboardType={decimals === 0 || decimals === 'clock' ? 'number-pad' : 'decimal-pad'}
          value={decimals === 'clock' && text !== '' ? clockText(text) : text}
          onChangeText={setText}
          onSubmitEditing={submit}
          placeholder={show(value)}
          placeholderTextColor={onColor ? colors.restDoneText : colors.muted}
          selectionColor={colors.ink}
          style={{ flex: 1, minHeight: 56, fontSize: 28, fontFamily: fonts.semibold, color: colors.ink }}
        />
        {/* 키보드가 올라와도 가려지지 않게 입력 칸 옆에 둔다. */}
        <Button label="확인" variant="solid" disabled={!valid} className="min-w-[88px]" onPress={submit} />
      </View>
      <Button label="닫기" onColor={onColor} className="-ml-3 self-start" onPress={onClose} />
    </View>
  );
}

/** 입력하는 동안 '32:30' 처럼 보여준다. 60 이 넘는 자리도 누른 그대로 둔다. */
function clockText(text: string): string {
  const d = text.replace(/\D/g, '').replace(/^0+/, '').slice(-6);
  if (d === '') return formatClock(0);
  const padded = d.padStart(3, '0');
  const minutes = padded.slice(-4, -2);
  const hours = padded.slice(0, -4);
  return `${hours ? `${hours}:` : ''}${minutes}:${padded.slice(-2)}`;
}
