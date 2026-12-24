import { getConnection, setRevoked } from '@/entities/server-connection';
import { ApiError, estimateFoods } from '@/shared/api';

export type Estimate = { kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null };
export type FoodToEstimate = { name: string; amount: string };
/** code 는 서버가 준 것이거나 NOT_CONNECTED, NEED_GRAMS, UNKNOWN_FOOD */
type Failure = { code: string; status: number; retryAfterSeconds: number | null };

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

/** 이름과 양으로 칼로리와 영양소를 추정한다. */
export async function requestEstimate(asked: FoodToEstimate): Promise<{ estimate: Estimate } | Failure> {
  const connection = getConnection();
  if (!connection || connection.revoked) return failure('NOT_CONNECTED');
  const { server } = connection;
  const { food, times: by } = toQuestion(asked);
  try {
    const found = (await estimateFoods(server, { foods: [food] })).foods[0];
    if (found?.kcal == null) return failure('UNKNOWN_FOOD');
    return {
      estimate: {
        kcal: times(found.kcal, by, 0, 20_000),
        proteinG: times(found.proteinG, by, 1, 999.9),
        carbsG: times(found.carbsG, by, 1, 999.9),
        fatG: times(found.fatG, by, 1, 999.9),
      },
    };
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    // 중량 없이 묻는 것을 모르는 옛 서버
    if (e.status === 400 && food.grams === undefined) return failure('NEED_GRAMS');
    if (e.code === 'UNAUTHORIZED' && getConnection()?.server.token === server.token) setRevoked();
    return { code: e.code, status: e.status, retryAfterSeconds: e.retryAfterSeconds };
  }
}

/** 음식을 적는 화면에서 추정한다. 하지 못하면 까닭을 돌려주고 직접 적게 둔다. retry 는 다시 물으면 될 수도 있는지 */
export async function estimateFood(food: FoodToEstimate): Promise<{ estimate: Estimate } | { notice: string; retry: boolean }> {
  const result = await requestEstimate(food);
  return 'estimate' in result ? result : describe(result);
}

function describe({ code, status }: Failure): { notice: string; retry: boolean } {
  if (code === 'NOT_CONNECTED') return { notice: '서버에 연결하면 칼로리와 영양소를 추정해 채웁니다.', retry: false };
  if (code === 'NEED_GRAMS') return { notice: '중량(g)을 적으면 칼로리와 영양소를 추정해 채웁니다.', retry: false };
  if (code === 'UNKNOWN_FOOD') return { notice: '무슨 음식인지 몰라 추정하지 못했습니다. 직접 적으세요.', retry: false };
  if (code === 'ESTIMATE_NOT_CONFIGURED') return { notice: '서버에 Claude API 키가 없어 추정할 수 없습니다. 직접 적으세요.', retry: false };
  if (code === 'DAILY_LIMIT_REACHED') return { notice: '오늘 추정할 수 있는 횟수를 다 썼습니다. 저장하면 내일 채웁니다.', retry: false };
  if (code === 'UNAUTHORIZED') return { notice: '서버가 이 휴대폰을 받지 않습니다. 설정에서 다시 연결하세요.', retry: false };
  if (status === 404) return { notice: '서버를 새 버전으로 올리면 추정할 수 있습니다. 직접 적으세요.', retry: false };
  if (code === 'ESTIMATE_BUSY') return { notice: '서버가 다른 음식을 추정하고 있습니다. 저장하면 나중에 채웁니다.', retry: true };
  if (code === 'NETWORK' || code === 'TIMEOUT') return { notice: '서버의 답을 받지 못했습니다. 저장하면 나중에 채웁니다.', retry: true };
  return { notice: '추정하지 못했습니다. 다시 하거나 직접 적으세요.', retry: true };
}

type State = { connected: boolean; running: boolean; paused: string | null };

/** 값을 채우지 못한 음식의 상태를 한 줄로 */
export function describeWanted(error: string | null, { connected, running, paused }: State): string {
  if (error === 'NEED_GRAMS') return '중량(g)을 적으면 칼로리를 계산합니다';
  if (error === 'UNKNOWN_FOOD') return '무슨 음식인지 몰라 계산하지 못함';
  if (error) return '칼로리를 계산하지 못함';
  if (!connected) return '서버에 연결하면 칼로리를 계산합니다';
  if (running) return '칼로리와 영양소 계산하는 중';
  if (paused === 'DAILY_LIMIT_REACHED') return '오늘 계산 횟수를 다 써서 내일 계산합니다';
  if (paused === 'ESTIMATE_NOT_CONFIGURED') return '서버에 Claude API 키가 없어 계산할 수 없음';
  if (paused === 'NETWORK' || paused === 'TIMEOUT') return '서버의 답이 없어 나중에 다시 계산합니다';
  return paused ? '지금은 계산할 수 없어 나중에 다시 합니다' : '칼로리 계산을 기다리는 중';
}
