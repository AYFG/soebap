import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Txt } from './text';

type Props = {
  label: string;
  /** 접혀 있을 때 오른쪽에 흐리게 보일 지금 값 */
  value?: string;
  open: boolean;
  onToggle: () => void;
  className?: string;
  children: ReactNode;
};

/** 누르면 그 자리에서 아래가 펼쳐지는 한 줄 */
export function FoldRow({ label, value = '', open, onToggle, className = '', children }: Props) {
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        className={`min-h-[64px] flex-row items-center justify-between border-b border-line active:opacity-60 ${className}`}
      >
        <Txt className="text-lg">{label}</Txt>
        <Txt className="text-lg text-muted">{open ? '접기' : value}</Txt>
      </Pressable>
      {open ? children : null}
    </View>
  );
}
