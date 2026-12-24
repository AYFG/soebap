import type { components, operations } from './schema';

type Schemas = components['schemas'];
export type SyncRecord = Schemas['SyncRecord'];
export type AnalyzedFood = Schemas['AnalyzedFood'];
export type Rejected = Schemas['Rejected'];
export type Question = Schemas['Question'];
export type AssistantUsage = Schemas['AssistantUsage'];

/** 등록한 서버. url 은 끝에 / 가 없다. */
export type Server = { url: string; token: string };

const TIMEOUT_MS = 30_000;
/** 서버가 최대 30초를 기다리므로 더 길게 둔다. */
const ANALYSIS_TIMEOUT_MS = 40_000;
/** 서버가 최대 20초를 기다린다. */
const ESTIMATE_TIMEOUT_MS = 30_000;
/** 서버가 최대 90초를 쓴다. */
const QUESTION_TIMEOUT_MS = 100_000;

/** 서버와 주고받지 못함. 서버에 닿지 않으면 code 는 NETWORK, 답이 늦으면 TIMEOUT 이고 status 는 0 */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly retryAfterSeconds: number | null,
  ) {
    super(`${status} ${code}`);
  }
}

type RequestOptions = {
  method: 'GET' | 'POST' | 'DELETE';
  token?: string;
  /** JSON 으로 보낼 값 */
  body?: unknown;
  jpeg?: Uint8Array<ArrayBuffer>;
  timeoutMs?: number;
  /** 답에 내용이 없는 요청. 204 만 성공이다. 중간의 프록시가 준 200 을 지운 것으로 보지 않는다. */
  noContent?: boolean;
};

async function request<T>(url: string, init: RequestOptions): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), init.timeoutMs ?? TIMEOUT_MS);
  let response: Response;
  let text: string;
  try {
    response = await fetch(url, {
      method: init.method,
      headers: {
        Accept: 'application/json, application/problem+json',
        ...(init.jpeg ? { 'Content-Type': 'image/jpeg' } : init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.jpeg ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
      signal: abort.signal,
    });
    text = await response.text();
  } catch {
    throw new ApiError(abort.signal.aborted ? 'TIMEOUT' : 'NETWORK', 0, null);
  } finally {
    clearTimeout(timer);
  }
  const body = parse(text);
  if (init.noContent ? response.status === 204 : response.ok && body) return body as T;
  const retryAfter = Number(response.headers.get('Retry-After'));
  throw new ApiError((body as Schemas['Problem'] | null)?.code ?? 'UNKNOWN', response.status, retryAfter > 0 ? retryAfter : null);
}

/** 다른 서버의 웹 화면처럼 JSON 이 아니면 null */
function parse(text: string): object | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

export const pairDevice = (url: string, body: Schemas['PairRequest']): Promise<Schemas['PairResponse']> =>
  request(`${url}/api/v1/devices/pair`, { method: 'POST', body });

export const uploadChanges = ({ url, token }: Server, changes: SyncRecord[]): Promise<Schemas['SyncResult']> =>
  request(`${url}/api/v1/sync/changes`, { method: 'POST', token, body: { changes } satisfies Schemas['UploadRequest'] });

export const analyzeMealPhoto = ({ url, token }: Server, jpeg: Uint8Array<ArrayBuffer>): Promise<Schemas['MealAnalysis']> =>
  request(`${url}/api/v1/meal-analyses`, { method: 'POST', token, jpeg, timeoutMs: ANALYSIS_TIMEOUT_MS });

export const estimateFoods = ({ url, token }: Server, body: { foods: { name: string; grams?: number; refresh?: boolean }[] }): Promise<{ foods: (Omit<Schemas['EstimatedFood'], 'grams'> & { grams?: number | null; understoodAs?: string | null })[] }> =>
  request(`${url}/api/v1/food-estimates`, { method: 'POST', token, body, timeoutMs: ESTIMATE_TIMEOUT_MS });

export const askQuestion = ({ url, token }: Server, body: Schemas['AskQuestion']): Promise<Schemas['Question']> =>
  request(`${url}/api/v1/assistant/questions`, { method: 'POST', token, body, timeoutMs: QUESTION_TIMEOUT_MS });

export const readConversation = ({ url, token }: Server, id: string): Promise<Schemas['ConversationDetail']> =>
  request(`${url}/api/v1/assistant/conversations/${id}`, { method: 'GET', token });

/** 대화 하나의 질문과 답을 지운다. 이미 없어도 성공이다. */
export const eraseConversation = ({ url, token }: Server, id: string): Promise<void> =>
  request(`${url}/api/v1/assistant/conversations/${id}`, { method: 'DELETE', token, noContent: true });

/** 서버의 내 기록과 이 휴대폰의 등록을 모두 지운다. */
export const eraseMyData = ({ url, token }: Server): Promise<void> => request(`${url}/api/v1/my-data`, { method: 'DELETE', token, noContent: true });

export const readAssistantUsage = ({ url, token }: Server): Promise<AssistantUsage> =>
  request(`${url}/api/v1/assistant/usage`, { method: 'GET', token });

export function readSnapshot(
  { url, token }: Server,
  { cursor, limit }: NonNullable<operations['readSnapshot']['parameters']['query']> = {},
): Promise<Schemas['SnapshotPage']> {
  const query = [cursor ? `cursor=${encodeURIComponent(cursor)}` : null, limit ? `limit=${limit}` : null].filter(Boolean).join('&');
  return request(`${url}/api/v1/sync/snapshot${query ? `?${query}` : ''}`, { method: 'GET', token });
}
