import { Pressable, type PressableProps } from 'react-native';

import { Txt } from './text';

type Props = Omit<PressableProps, 'children'> & {
  label: string;
  /** solid: 화면에서 가장 중요한 버튼, line: 고르는 값, plain: 그 밖의 동작 */
  variant?: 'solid' | 'line' | 'plain';
  selected?: boolean;
  /** 휴식 끝 화면 위에 놓일 때 */
  onColor?: boolean;
  className?: string;
};

export function Button({ label, variant = 'plain', selected, onColor, className = '', disabled, ...props }: Props) {
  const filled = variant === 'solid' || selected;
  const box = filled ? 'bg-ink' : variant === 'line' ? (onColor ? 'border border-ink' : 'border border-line') : '';
  const text = filled ? 'font-semibold text-background' : onColor ? 'text-rest-done-text' : 'text-ink';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      className={`min-h-touch min-w-touch items-center justify-center px-3 active:opacity-60 ${variant === 'solid' ? 'min-h-[56px]' : ''} ${box} ${disabled ? 'opacity-40' : ''} ${className}`}
      {...props}
    >
      <Txt className={`text-center ${variant === 'solid' ? 'text-lg' : ''} ${text}`}>{label}</Txt>
    </Pressable>
  );
}
