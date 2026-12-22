/** EXIF 의 찍은 시각('2030:01:28 12:10:00', 휴대폰 시각)을 읽는다. 없거나 이상하면 null */
export function parseTakenAt(exif: Record<string, unknown> | null | undefined, now: number): number | null {
  const text = exif?.DateTimeOriginal ?? exif?.DateTime;
  const m = typeof text === 'string' ? /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(text) : null;
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  const at = new Date(y, mo - 1, d, h, mi, s).getTime();
  return y >= 2000 && mo >= 1 && at <= now ? at : null;
}
