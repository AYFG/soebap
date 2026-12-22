import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { colors } from '@/shared/config';
import { formatDate } from '@/shared/lib';
import { Txt } from '@/shared/ui';

import { makeScale, nearestPoint, type ChartPoint } from '../model/scale';

type Props = {
  label: string;
  points: readonly ChartPoint[];
  /** 참고로 흐리게 찍는 점. 예: 매일 잰 체중 */
  dots?: readonly ChartPoint[];
  from: string;
  to: string;
  format: (value: number) => string;
  /** 고른 날에 함께 보여줄 참고 점의 이름 */
  dotLabel?: string;
  height?: number;
};

const PAD = 6;

/** 흰 선 하나. 누르거나 끌면 가장 가까운 날의 값을 보여준다. */
export function ProgressChart({ label, points, dots = [], from, to, format, dotLabel, height = 160 }: Props) {
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);

  if (points.length === 0) {
    return (
      <View>
        <Txt className="text-muted">{label}</Txt>
        <Txt className="py-6 text-lg">이 기간의 기록 없음</Txt>
      </View>
    );
  }

  const scale = makeScale([...points, ...dots].map((p) => p.value), from, to, Math.max(1, width - PAD * 2), height - PAD * 2);
  const at = (p: ChartPoint) => ({ x: scale.x(p.date) + PAD, y: scale.y(p.value) + PAD });
  const shown = points.find((p) => p.date === picked) ?? points[points.length - 1]!;
  const dot = dots.find((d) => d.date === shown.date);
  const pick = (x: number) => setPicked(nearestPoint(points, x - PAD, scale)?.date ?? null);
  const mark = at(shown);

  return (
    <View accessibilityLabel={`${label} ${formatDate(shown.date)} ${format(shown.value)}`}>
      <View className="flex-row items-end justify-between">
        <Txt className="text-muted">{label}</Txt>
        <Txt className="font-semibold">
          <Txt className="text-muted">{formatDate(shown.date)}  </Txt>
          {format(shown.value)}
          {dot && dotLabel ? <Txt className="text-muted">{`  ${dotLabel} ${format(dot.value)}`}</Txt> : null}
        </Txt>
      </View>
      <View
        className="mt-3"
        style={{ height }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
        onResponderMove={(e) => pick(e.nativeEvent.locationX)}
      >
        {width > 0 ? (
          <Svg width={width} height={height} pointerEvents="none">
            {dots.map((d) => (
              <Circle key={d.date} cx={at(d).x} cy={at(d).y} r={2} fill={colors.elapsed} />
            ))}
            {picked ? <Line x1={mark.x} x2={mark.x} y1={0} y2={height} stroke={colors.line} strokeWidth={1} /> : null}
            <Polyline
              points={points.map((p) => `${at(p).x},${at(p).y}`).join(' ')}
              fill="none"
              stroke={colors.ink}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <Circle cx={mark.x} cy={mark.y} r={4} fill={colors.ink} />
          </Svg>
        ) : null}
      </View>
      <View className="mt-1 flex-row justify-between border-t border-line pt-1">
        <Txt className="text-sm text-muted">{formatDate(from)}</Txt>
        <Txt className="text-sm text-muted">
          {scale.min === scale.max ? format(scale.min) : `${format(scale.min)} – ${format(scale.max)}`}
        </Txt>
        <Txt className="text-sm text-muted">{formatDate(to)}</Txt>
      </View>
    </View>
  );
}
