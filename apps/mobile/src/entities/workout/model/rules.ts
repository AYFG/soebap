type Progress = { status: 'IN_PROGRESS' | 'SKIPPED' | 'REPLACED'; targetSets: number; sets: readonly unknown[] };

/** 아직 채울 세트가 남은 종목 */
export const isRemaining = (e: Progress) => e.status === 'IN_PROGRESS' && e.sets.length < e.targetSets;

/** 순서대로 가장 앞에 남은 종목이 지금 할 종목이다. 뒤로 미룬 종목은 남은 세트부터 이어서 한다. */
export const currentExercise = <T extends Progress>(exercises: readonly T[]): T | undefined =>
  exercises.find(isRemaining);

const MINUTE = 60_000;
/** 입력이 없을 때 알리는 시간 */
export const IDLE_REMIND_MS = 30 * MINUTE;
/** 알린 뒤에도 이만큼 더 입력이 없으면 자동으로 끝낸다. */
export const IDLE_FINISH_MS = IDLE_REMIND_MS + 30 * MINUTE;

export const isAbandoned = (lastInputAt: number, now: number) => now - lastInputAt >= IDLE_FINISH_MS;
