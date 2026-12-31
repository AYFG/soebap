import { View } from 'react-native';

import { Button } from './button';
import { Txt } from './text';

type Props = {
  title: string;
  /** 무엇이 지워지고 남는지 */
  text: string;
  onCancel: () => void;
  onConfirm: () => void;
};

/** 한 번에 많이 지우거나 되돌릴 수 없을 때 화면 아래에 펼쳐 한 번 묻는다. */
export function ConfirmBar({ title, text, onCancel, onConfirm }: Props) {
  return (
    <View accessibilityLiveRegion="polite" className="border-t border-line px-6 pt-4">
      <Txt className="text-lg font-semibold">{title}</Txt>
      <Txt className="mt-1 text-muted">{text}</Txt>
      <View className="mt-3 flex-row gap-2">
        <Button label="취소" variant="line" className="flex-1" onPress={onCancel} />
        <Button label="지우기" variant="solid" className="flex-1" onPress={onConfirm} />
      </View>
    </View>
  );
}
