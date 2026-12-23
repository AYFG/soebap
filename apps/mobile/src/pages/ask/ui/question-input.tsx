import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { MAX_QUESTION_LENGTH } from '@/features/ask-question';
import { colors, fonts } from '@/shared/config';
import { Button } from '@/shared/ui';

type Props = {
  placeholder: string;
  disabled: boolean;
  /** 보냈으면 true. 그때만 입력을 비운다. */
  onAsk: (text: string) => boolean;
};

export function QuestionInput({ placeholder, disabled, onAsk }: Props) {
  const [text, setText] = useState('');
  return (
    <View className="flex-row items-end gap-2 border-t border-line pl-6 pr-3 pt-2">
      <TextInput
        multiline
        accessibilityLabel="질문"
        value={text}
        onChangeText={setText}
        maxLength={MAX_QUESTION_LENGTH}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        selectionColor={colors.ink}
        style={{ flex: 1, minHeight: 48, maxHeight: 140, paddingVertical: 12, paddingHorizontal: 0, fontSize: 18, fontFamily: fonts.regular, color: colors.ink }}
      />
      <Button label="묻기" disabled={disabled || text.trim() === ''} onPress={() => onAsk(text) && setText('')} />
    </View>
  );
}
