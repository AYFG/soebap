import { Text, useWindowDimensions, type TextProps } from 'react-native';

/** 글꼴의 위아래 여백을 빼서 보이는 글자와 누르는 영역을 맞춘다. */
export function Txt({ className = '', style, ...props }: TextProps & { className?: string }) {
  return (
    <Text
      {...props}
      className={`font-regular text-base text-ink ${className}`}
      style={[{ includeFontPadding: false, fontVariant: ['tabular-nums'] }, style]}
    />
  );
}

const NARROW = /[.:,]/;
const widthInEm = (text: string) => [...text].reduce((sum, c) => sum + (NARROW.test(c) ? 0.32 : 0.68), 0);

/** 화면 너비에 맞는 큰 글자의 크기. 긴 숫자일수록 작아진다. */
export function useBigFontSize(text: string, max: number, reservedWidth = 48): number {
  const { width } = useWindowDimensions();
  return Math.floor(Math.min(max, (width - reservedWidth) / widthInEm(text)));
}

/** 화면을 채우는 글자 */
export function BigText({
  children,
  max,
  reservedWidth,
  className = '',
}: {
  children: string;
  max: number;
  reservedWidth?: number;
  className?: string;
}) {
  const fontSize = useBigFontSize(children, max, reservedWidth);
  return (
    <Txt
      className={`font-black ${className}`}
      style={{ fontSize, lineHeight: Math.round(fontSize * 1.02), letterSpacing: -fontSize * 0.03 }}
      numberOfLines={1}
      allowFontScaling={false}
    >
      {children}
    </Txt>
  );
}
