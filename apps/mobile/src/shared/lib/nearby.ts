/** 고르기 쉬운 가까운 값 8개. 최솟값보다 작은 자리는 위쪽 값으로 채운다. */
export function nearbyValues(current: number, step: number, min: number, max = Infinity): number[] {
  const values: number[] = [];
  for (let i = -4; i < 0; i++) if (current + i * step >= min) values.push(current + i * step);
  for (let i = 1; values.length < 8 && current + i * step <= max; i++) values.push(current + i * step);
  return values;
}
