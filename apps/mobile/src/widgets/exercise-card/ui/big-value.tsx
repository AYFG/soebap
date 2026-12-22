import { Pressable, useWindowDimensions, View } from 'react-native';

import { BigText, Txt } from '@/shared/ui';

type Props = {
  text: string;
  unit: string;
  note?: string;
  label: string;
  active: boolean;
  onColor: boolean;
  onPress: () => void;
};

/** 화면을 채우는 무게나 횟수. 누르는 영역은 글자 크기를 넘지 않는다. */
export function BigValue({ text, unit, note, label, active, onColor, onPress }: Props) {
  const { height } = useWindowDimensions();
  return (
    <View className="flex-row items-end">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${text}${unit}, ${label}`}
        className={`active:opacity-60 ${active ? 'border-b-2 border-ink' : 'border-b-2 border-transparent'}`}
        onPress={onPress}
      >
        <BigText max={Math.min(180, height * 0.19)} reservedWidth={128}>
          {text}
        </BigText>
      </Pressable>
      <View className="flex-1 pb-3 pl-3">
        <Txt className="text-xl">{unit}</Txt>
        {note ? <Txt className={`text-sm ${onColor ? 'text-rest-done-text' : 'text-muted'}`}>{note}</Txt> : null}
      </View>
    </View>
  );
}
