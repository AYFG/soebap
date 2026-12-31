/** 제목 한 줄과 그 아래 줄들. 자리가 모자라면 오래된 줄부터 빼고, 제목과 한 줄도 들어가지 않으면 비운다. */
export function recentLines(title: string, lines: readonly string[], maxLines: number): string[] {
  const room = Math.floor(maxLines) - 1;
  return room < 1 || lines.length === 0 ? [] : [title, ...lines.slice(-room)];
}
