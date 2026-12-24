import { ESTIMATE_TEXTS } from '@/entities/meal';
import { getConnection, setRevoked } from '@/entities/server-connection';
import { ApiError, estimateFoods } from '@/shared/api';

export type Estimate = {
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  /** 중량을 모르고 물어 서버가 짐작한 전체 중량(g) */
  grams: number | null;
  /** 서버가 다르게 알아들은 이름 */
  understoodAs: string | null;
};
export type FoodToEstimate = { name: string; amount: string };
/** code 는 서버가 준 것이거나 NOT_CONNECTED, NEED_GRAMS, UNKNOWN_FOOD, OLD_SERVER */
export type Failure = { code: string; status: number; retryAfterSeconds: number | null };

const failure = (code: string): Failure => ({ code, status: 0, retryAfterSeconds: null });

type Question = { food: { name: string; grams?: number }; times: number };

/**
 * 서버에 물을 음식과, 받은 값에 곱할 수. 중량을 모르면 빼고 물어 서버가 1인분으로 짐작한다.
 * '1공기', '2개'처럼 적은 양은 이름에 붙이면 그 양으로 짐작한다.
 */
export function toQuestion({ name, amount }: FoodToEstimate): Question {
  const grams = Number(/^(?:약 )?(\d{1,4})g$/.exec(amount)?.[1]);
  if (grams) return { food: { name, grams }, times: 1 };
  const servings = Number(/^(\d+(?:\.\d+)?)인분$/.exec(amount)?.[1]);
  return servings ? { food: { name }, times: servings } : { food: { name: `${name} ${amount}` }, times: 1 };
}

/** 기록할 수 있는 자릿수와 범위로 */
const times = (value: number | null | undefined, by: number, decimals: 0 | 1, max: number): number | null =>
  value == null ? null : Math.min(max, Number((value * by).toFixed(decimals)));

/**
 * 이름과 양으로 칼로리와 영양소를 추정한다.
 * @param refresh 서버가 저장해 둔 값을 쓰지 않고 새로 추정한다
 */
export async function requestEstimate(asked: FoodToEstimate, refresh = false): Promise<{ estimate: Estimate } | Failure> {
  const connection = getConnection();
  if (!connection || connection.revoked) return failure('NOT_CONNECTED');
  const { server } = connection;
  const { food, times: by } = toQuestion(asked);
  try {
    const found = (await estimateFoods(server, { foods: [refresh ? { ...food, refresh } : food] })).foods[0];
    if (found?.kcal == null) return failure('UNKNOWN_FOOD');
    return {
      estimate: {
        kcal: times(found.kcal, by, 0, 20_000),
        proteinG: times(found.proteinG, by, 1, 999.9),
        carbsG: times(found.carbsG, by, 1, 999.9),
        fatG: times(found.fatG, by, 1, 999.9),
        grams: food.grams === undefined && found.grams ? Math.round(found.grams * by) : null,
        understoodAs: found.understoodAs && found.understoodAs !== food.name ? found.understoodAs : null,
      },
    };
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    // 새로 추정하거나 중량 없이 묻는 것을 모르는 옛 서버
    if (e.status === 400 && refresh) return requestEstimate(asked);
    if (e.status === 400 && food.grams === undefined) return failure('NEED_GRAMS');
    if (e.status === 404) return failure('OLD_SERVER');
    if (e.code === 'UNAUTHORIZED' && getConnection()?.server.token === server.token) setRevoked();
    return { code: e.code, status: e.status, retryAfterSeconds: e.retryAfterSeconds };
  }
}

const reason = (code: string): string => ESTIMATE_TEXTS.failures[code] ?? ESTIMATE_TEXTS.failed;

/** 음식을 적는 화면에서 추정한다. 하지 못하면 까닭을 돌려준다. */
export async function estimateFood(food: FoodToEstimate, refresh = false): Promise<{ estimate: Estimate } | { notice: string; unknown: boolean }> {
  const result = await requestEstimate(food, refresh);
  return 'estimate' in result ? result : { notice: reason(result.code), unknown: result.code === 'UNKNOWN_FOOD' };
}

type State = { connected: boolean; running: boolean; paused: string | null };

/** 뒤에서 채우는 음식의 상태를 한 줄로 */
export function describeWanted(error: string | null, { connected, running, paused }: State): string {
  if (error) return reason(error);
  if (!connected) return reason('NOT_CONNECTED');
  if (running) return ESTIMATE_TEXTS.running;
  return paused ? reason(paused) : ESTIMATE_TEXTS.waiting;
}
