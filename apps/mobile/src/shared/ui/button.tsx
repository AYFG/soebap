import { Pressable, type PressableProps } from 'react-native';

import { Txt } from './text';

type Props = Omit<PressableProps, 'children'> & {
  label: string;
  /** label 위에 작게 적는 말 */
  caption?: string;
  /** solid: 화면에서 가장 중요한 버튼, line: 고르는 값, plain: 그 밖의 동작 */
  variant?: 'solid' | 'line' | 'plain';
  selected?: boolean;
  /** 휴식 끝 화면 위에 놓일 때 */
  onColor?: boolean;
  className?: string;
};

export function Button({ label, caption, variant = 'plain', selected, onColor, className = '', disabled, ...props }: Props) {
  const filled = variant === 'solid' || selected;
  const box = filled ? 'bg-ink' : variant === 'line' ? (onColor ? 'border border-ink' : 'border border-line') : '';
  const text = filled ? 'font-semibold text-background' : onColor ? 'text-rest-done-text' : 'text-ink';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      className={`btn active:opacity-60 ${variant === 'solid' ? 'btn-solid' : ''} ${box} ${disabled ? 'opacity-40' : ''} ${className}`}
      {...props}
    >
      {caption ? <Txt className={`text-center text-xs ${text}`}>{caption}</Txt> : null}
      <Txt className={`text-center ${variant === 'solid' ? 'text-lg' : ''} ${text}`}>{label}</Txt>
    </Pressable>
  );
}
