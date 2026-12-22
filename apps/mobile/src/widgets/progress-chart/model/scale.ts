export type ChartPoint = { date: string; value: number };

const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

export type Scale = { x: (date: string) => number; y: (value: number) => number; min: number; max: number };

/** 날짜와 값을 그림 안의 자리로 바꾼다. 값이 모두 같으면 가운데에 둔다. */
export function makeScale(values: readonly number[], from: string, to: string, width: number, height: number): Scale {
  const [min, max] = [Math.min(...values), Math.max(...values)];
  const days = Math.max(1, day(to) - day(from));
  return {
    min,
    max,
    x: (date) => ((day(date) - day(from)) / days) * width,
    y: (value) => (max === min ? height / 2 : height - ((value - min) / (max - min)) * height),
  };
}

/** 누른 자리에서 가장 가까운 날의 점 */
export function nearestPoint<T extends ChartPoint>(points: readonly T[], x: number, scale: Pick<Scale, 'x'>): T | null {
  let best: T | null = null;
  for (const p of points) if (!best || Math.abs(scale.x(p.date) - x) < Math.abs(scale.x(best.date) - x)) best = p;
  return best;
}
