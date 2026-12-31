import { Pressable, useWindowDimensions, View } from 'react-native';

import { recentLines } from '@/shared/lib';

import { BigText, Txt, useBigFontSize } from './text';

type Props = {
  text: string;
  unit: string;
  note?: string;
  /** note 자리에 한 줄씩 쌓는 글. 큰 글자의 높이를 넘으면 오래된 줄부터 뺀다. */
  recent?: { title: string; lines: readonly string[] };
  label: string;
  active: boolean;
  onColor?: boolean;
  onPress: () => void;
};

const RESERVED_WIDTH = 128;
/** 단위(text-xl)와 참고 글씨(text-sm)의 줄 높이, 그 아래 여백(pb-3) */
const UNIT_HEIGHT = 28;
const NOTE_HEIGHT = 20;
const BOTTOM_PADDING = 12;

/** 화면을 채우는 입력값. 누르는 영역은 글자 크기를 넘지 않는다. */
export function BigValue({ text, unit, note, recent, label, active, onColor, onPress }: Props) {
  const { height, fontScale } = useWindowDimensions();
  const max = Math.min(180, height * 0.19);
  const room = useBigFontSize(text, max, RESERVED_WIDTH) - UNIT_HEIGHT * fontScale - BOTTOM_PADDING;
  const lines = recent ? recentLines(recent.title, recent.lines, room / (NOTE_HEIGHT * fontScale)) : [];
  const noteClass = `text-sm ${onColor ? 'text-rest-done-text' : 'text-muted'}`;
  return (
    <View className="flex-row items-end">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${text}${unit}, ${label}`}
        className={`active:opacity-60 ${active ? 'border-b-2 border-ink' : 'border-b-2 border-transparent'}`}
        onPress={onPress}
      >
        <BigText max={max} reservedWidth={RESERVED_WIDTH}>
          {text}
        </BigText>
      </Pressable>
      <View className="flex-1 pb-3 pl-3">
        <Txt className="text-xl">{unit}</Txt>
        {note ? <Txt className={noteClass}>{note}</Txt> : null}
        {lines.map((line, i) => (
          <Txt key={i} numberOfLines={1} adjustsFontSizeToFit className={noteClass}>
            {line}
          </Txt>
        ))}
      </View>
    </View>
  );
}
