import type { components, operations } from './schema';

type Schemas = components['schemas'];
export type SyncRecord = Schemas['SyncRecord'];
export type Rejected = Schemas['Rejected'];

/** 등록한 서버. url 은 끝에 / 가 없다. */
export type Server = { url: string; token: string };

const TIMEOUT_MS = 30_000;

/** 서버와 주고받지 못함. 서버에 닿지 않았거나 답이 늦으면 code 는 NETWORK, status 는 0 */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly retryAfterSeconds: number | null,
  ) {
    super(`${status} ${code}`);
  }
}

async function request<T>(url: string, init: { method: 'GET' | 'POST'; token?: string; body?: unknown }): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  let response: Response;
  let text: string;
  try {
    response = await fetch(url, {
      method: init.method,
      headers: {
        Accept: 'application/json, application/problem+json',
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: abort.signal,
    });
    text = await response.text();
  } catch {
    throw new ApiError('NETWORK', 0, null);
  } finally {
    clearTimeout(timer);
  }
  const body = parse(text);
  if (response.ok && body) return body as T;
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

export function readSnapshot(
  { url, token }: Server,
  { cursor, limit }: NonNullable<operations['readSnapshot']['parameters']['query']> = {},
): Promise<Schemas['SnapshotPage']> {
  const query = [cursor ? `cursor=${encodeURIComponent(cursor)}` : null, limit ? `limit=${limit}` : null].filter(Boolean).join('&');
  return request(`${url}/api/v1/sync/snapshot${query ? `?${query}` : ''}`, { method: 'GET', token });
}
