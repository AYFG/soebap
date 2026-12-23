import { getConnection, setRevoked } from '@/entities/server-connection';
import { ApiError, estimateFoods } from '@/shared/api';

type Result =
  | { estimate: { kcal: number; proteinG: number; carbsG: number | null; fatG: number | null } }
  /** retry: 같은 음식을 다시 물으면 될 수도 있는지 */
  | { notice: string; retry: boolean };

/** 이름과 중량으로 칼로리와 영양소를 추정한다. 하지 못하면 까닭을 돌려주고 직접 적게 둔다. */
export async function estimateFood(food: { name: string; grams: number }): Promise<Result> {
  const connection = getConnection();
  if (!connection || connection.revoked) return { notice: '서버에 연결하면 칼로리와 단백질을 추정해 채웁니다.', retry: false };
  const { server } = connection;
  try {
    const found = (await estimateFoods(server, { foods: [food] })).foods[0];
    if (found?.kcal == null || found.proteinG == null) return { notice: '무슨 음식인지 몰라 추정하지 못했습니다. 직접 적으세요.', retry: false };
    return { estimate: { kcal: found.kcal, proteinG: found.proteinG, carbsG: found.carbsG ?? null, fatG: found.fatG ?? null } };
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    if (e.code === 'UNAUTHORIZED' && getConnection()?.server.token === server.token) setRevoked();
    return describe(e);
  }
}

function describe({ code, status }: ApiError): { notice: string; retry: boolean } {
  if (code === 'ESTIMATE_NOT_CONFIGURED') return { notice: '서버에 Claude API 키가 없어 추정할 수 없습니다. 직접 적으세요.', retry: false };
  if (code === 'DAILY_LIMIT_REACHED') return { notice: '오늘 추정할 수 있는 횟수를 다 썼습니다. 직접 적으세요.', retry: false };
  if (code === 'UNAUTHORIZED') return { notice: '서버가 이 휴대폰을 받지 않습니다. 설정에서 다시 연결하세요.', retry: false };
  if (status === 404) return { notice: '서버를 새 버전으로 올리면 추정할 수 있습니다. 직접 적으세요.', retry: false };
  if (code === 'ESTIMATE_BUSY') return { notice: '서버가 다른 음식을 추정하고 있습니다. 잠시 뒤에 다시 하거나 직접 적으세요.', retry: true };
  if (code === 'NETWORK' || code === 'TIMEOUT') return { notice: '서버의 답을 받지 못했습니다. 다시 하거나 직접 적으세요.', retry: true };
  return { notice: '추정하지 못했습니다. 다시 하거나 직접 적으세요.', retry: true };
}
