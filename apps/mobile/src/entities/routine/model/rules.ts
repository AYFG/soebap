import { BODY_PART_LABELS, BODY_PARTS, type BodyPart } from '@/entities/exercise/@x/routine';

/** 넣은 종목의 부위를 종목 순서대로 이어 이름을 짓는다. 예: 가슴·어깨·삼두 */
export function routineName(bodyParts: readonly BodyPart[]): string {
  return [...new Set(bodyParts)].map((p) => BODY_PART_LABELS[p]).join('·');
}

/**
 * 마지막으로 한 루틴의 다음 순서. 쉰 날과 상관없이 이어지고, 끝까지 돌면 처음으로 온다.
 * 마지막 루틴이 지워졌어도 그 자리의 다음부터 잇는다.
 */
export function nextRoutine<T extends { position: number }>(
  routines: readonly T[],
  lastPosition: number | null,
): T | undefined {
  const sorted = [...routines].sort((a, b) => a.position - b.position);
  if (lastPosition === null) return sorted[0];
  return sorted.find((r) => r.position > lastPosition) ?? sorted[0];
}

export const sortByBodyPart = <T extends { bodyPart: BodyPart }>(items: readonly T[]): T[] =>
  [...items].sort((a, b) => BODY_PARTS.indexOf(a.bodyPart) - BODY_PARTS.indexOf(b.bodyPart));
