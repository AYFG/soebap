import { useQuery } from '@tanstack/react-query';

import { connectionQuery } from '@/entities/server-connection';
import { ask, assistantUsageQuery, retryQuestion, useAskState } from '@/features/ask-question';
import { upload } from '@/features/upload-changes';

import { availability } from './availability';

// 방금 적은 기록도 답에 들어가게 먼저 올린다. 올리지 못해도 서버에 있는 기록으로 묻는다.
const prepare = () => upload({ retryRejected: false });

export function useAsk() {
  const { data: connection } = useQuery(connectionQuery);
  const connected = connection === undefined ? undefined : connection !== null && !connection.revoked;
  const { data: usage, error, isFetching, refetch } = useQuery(assistantUsageQuery(connected && connection ? connection.server : null));
  const { runningId, deleting } = useAskState();
  const state = availability({ connected, usage, error });
  return {
    state,
    runningId,
    connected: connected === true,
    checking: isFetching,
    recheck: () => void refetch(),
    canAsk: state.kind === 'READY' && runningId === null && !deleting,
    ask: (text: string, conversationId: string | null) => ask(text, conversationId, prepare),
    retry: (id: string) => void retryQuestion(id, prepare),
  };
}
