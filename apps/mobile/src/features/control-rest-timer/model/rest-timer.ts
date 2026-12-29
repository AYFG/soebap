import { adjustRest } from '@/entities/exercise';
import { getActiveWorkout, REST_CLEARED, touchState, type WorkoutState } from '@/entities/workout';
import { getSet } from '@/entities/workout-set';
import { transact } from '@/shared/db';
import { useNow } from '@/shared/lib';

/** 휴식이 끝난 뒤 화면 색이 바뀌어 있는 시간 */
export const REST_DONE_MS = 10_000;

/** 화면의 시각이 저장한 시각보다 늦을 수 있는 정도 */
const CLOCK_LAG_MS = 2000;

export type RestPhase =
  | { kind: 'NONE' }
  | { kind: 'RESTING'; remainingSeconds: number; remainingRatio: number }
  | { kind: 'DONE' };

type RestState = Pick<WorkoutState, 'restStartedAt' | 'restEndsAt' | 'lastInputAt'>;

/** 저장된 시각만으로 지금 상태를 구한다. 앱이 꺼졌다 켜져도 정확하다. */
export function restPhase({ restStartedAt, restEndsAt, lastInputAt }: RestState, now: number): RestPhase {
  if (restStartedAt === null || restEndsAt === null) return { kind: 'NONE' };
  // 기기 시각을 뒤로 돌리면 얼마나 쉬었는지 알 수 없으므로 멈춰 두지 않고 끝낸다.
  if (restStartedAt - now > CLOCK_LAG_MS) return { kind: 'NONE' };
  // 화면의 시각이 한 박자 늦어도 정한 휴식보다 길게 보이지 않게 한다.
  const remaining = restEndsAt - Math.max(now, restStartedAt);
  if (remaining > 0) {
    return {
      kind: 'RESTING',
      remainingSeconds: Math.ceil(remaining / 1000),
      remainingRatio: remaining / (restEndsAt - restStartedAt),
    };
  }
  return -remaining < REST_DONE_MS && lastInputAt < restEndsAt ? { kind: 'DONE' } : { kind: 'NONE' };
}

const TICK_MS = 200;

export function useRestPhase(state: RestState): RestPhase {
  const now = useNow(TICK_MS, state.restEndsAt === null ? 0 : state.restEndsAt + REST_DONE_MS);
  return restPhase(state, now);
}

/** 이번 휴식을 늘리거나 줄이고, 그 종목의 휴식 시간으로 기억한다. */
export function adjustRestTimer(deltaSeconds: number, now = Date.now()): void {
  transact(() => {
    const active = getActiveWorkout();
    if (!active?.state.restEndsAt || !active.state.restSetId) return;
    const { restSetId, restEndsAt } = active.state;
    // 쉬는 동안 그 세트를 지웠어도 휴식은 이어지므로 지운 세트에서도 종목을 찾는다.
    const owner = getSet(restSetId)?.sessionExerciseId;
    const rested = active.exercises.find((e) => e.id === owner);
    if (!rested) return;
    const applied = adjustRest(rested.exerciseId, deltaSeconds);
    touchState(active.session.id, now, { restEndsAt: restEndsAt + applied * 1000 });
  });
}

export function endRest(now = Date.now()): void {
  const active = getActiveWorkout();
  if (active) touchState(active.session.id, now, REST_CLEARED);
}
