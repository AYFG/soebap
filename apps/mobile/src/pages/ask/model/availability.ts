import type { ApiError, AssistantUsage } from '@/shared/api';

export type Availability =
  | { kind: 'LOADING' | 'NOT_CONNECTED' | 'NOT_CONFIGURED' | 'OLD_SERVER' }
  | { kind: 'READY' | 'LIMIT'; usage: AssistantUsage }
  | { kind: 'ERROR'; error: unknown };

type Input = {
  /** 아직 읽지 않았으면 undefined */
  connected: boolean | undefined;
  usage: AssistantUsage | undefined;
  error: unknown;
};

/** 지금 물을 수 있는지. 물을 수 없으면 그 까닭 */
export function availability({ connected, usage, error }: Input): Availability {
  if (connected === undefined) return { kind: 'LOADING' };
  if (!connected) return { kind: 'NOT_CONNECTED' };
  // 다시 읽지 못했으면 전에 읽은 값이 남아 있어도 오류를 알린다.
  if (error) return (error as Partial<ApiError>).status === 404 ? { kind: 'OLD_SERVER' } : { kind: 'ERROR', error };
  if (!usage) return { kind: 'LOADING' };
  if (!usage.configured) return { kind: 'NOT_CONFIGURED' };
  return { kind: usage.costUsd >= usage.limitUsd ? 'LIMIT' : 'READY', usage };
}
