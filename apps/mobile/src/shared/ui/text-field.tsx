import type { ComponentRef, Ref } from 'react';
import { ActivityIndicator, TextInput, View, type TextInputProps } from 'react-native';

import { colors, fonts } from '@/shared/config';

import { Txt } from './text';

type Props = Pick<TextInputProps, 'autoFocus' | 'keyboardType' | 'maxLength' | 'autoCapitalize' | 'autoCorrect' | 'onSubmitEditing'> & {
  label: string;
  value: string;
  unit?: string;
  placeholder?: string;
  /** 이름표 옆의 작은 표시 */
  mark?: string | null;
  loading?: boolean;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  onChange: (text: string) => void;
};

/** 밑줄만 있는 글자 입력 */
export function TextField({ label, value, unit, placeholder, mark, loading, inputRef, onChange, ...props }: Props) {
  return (
    <View>
      <View className="flex-row flex-wrap justify-between">
        <Txt className="text-sm text-muted">{label}</Txt>
        {mark ? <Txt className="text-sm font-semibold">{mark}</Txt> : null}
      </View>
      <View className="flex-row items-center border-b border-line">
        <TextInput
          {...props}
          ref={inputRef}
          accessibilityLabel={mark ? `${label}, ${mark}` : label}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          selectionColor={colors.ink}
          style={{ flex: 1, minHeight: 52, padding: 0, fontSize: 22, fontFamily: fonts.semibold, color: colors.ink }}
        />
        {loading ? <ActivityIndicator size="small" color={colors.muted} className="mr-2" /> : null}
        {unit ? <Txt className="text-lg text-muted">{unit}</Txt> : null}
      </View>
    </View>
  );
}
