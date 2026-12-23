import { queryOptions } from '@tanstack/react-query';
import { create } from 'zustand';

import { fromAnswer, getQuestion, insertQuestion, updateQuestion, type Question } from '@/entities/question';
import { getConnection, setRevoked } from '@/entities/server-connection';
import { ApiError, askQuestion, readAssistantUsage, readConversation, type Server } from '@/shared/api';
import { queryClient } from '@/shared/db';

export const MAX_QUESTION_LENGTH = 1000;

/** 서버가 답을 만드는 동안 다시 확인하는 간격과 횟수. 서버는 90초 안에 끝낸다. */
const CHECK_MS = 3000;
const CHECKS = 35;

type Prepare = () => Promise<unknown>;

/** runningId: 답을 기다리는 질문. 한 번에 하나만 묻는다. deleting: 대화를 지우는 중이라 묻지 않는다. */
export const useAskState = create<{ runningId: string | null; deleting: boolean }>(() => ({ runningId: null, deleting: false }));

const isBusy = () => useAskState.getState().runningId !== null || useAskState.getState().deleting;

/**
 * 질문을 적고 서버에 보낸다. 답은 뒤에서 기다리므로 화면을 옮겨도 된다.
 * @param prepare 보내기 전에 할 일. 방금 적은 기록도 답에 들어가게 변경분을 올린다.
 * @returns 대화 id. 다른 답을 기다리는 중이면 묻지 않고 null
 */
export function ask(text: string, conversationId: string | null, prepare: Prepare): string | null {
  const question = text.trim();
  if (question === '' || question.length > MAX_QUESTION_LENGTH || isBusy()) return null;
  const row = insertQuestion(question, conversationId);
  void run(row, (server) => send(server, row, prepare));
  return row.conversationId;
}

/** 답을 받지 못한 질문을 같은 id 로 다시 보낸다. 서버가 이미 답했으면 요금 없이 그 답을 받는다. */
export function retryQuestion(id: string, prepare: Prepare): Promise<void> {
  const row = getQuestion(id);
  if (!row || row.answer !== null) return Promise.resolve();
  return run(row, (server) => send(server, row, prepare));
}

/** 답을 기다리다 앱이 꺼졌던 질문의 답을 찾는다. 새로 묻지 않으므로 요금이 없다. */
export function resumeQuestion(id: string): Promise<void> {
  const row = getQuestion(id);
  if (!row || row.answer !== null || row.error !== null) return Promise.resolve();
  return run(row, (server) => findAnswer(server, row));
}

type Answer = Pick<Question, 'mealSuggestions'> & { answer: string };

async function run({ id }: Question, getAnswer: (server: Server) => Promise<Answer>): Promise<void> {
  if (isBusy()) return;
  useAskState.setState({ runningId: id });
  const server = getConnection()?.server;
  try {
    if (!server) throw new ApiError('UNAUTHORIZED', 0, null);
    updateQuestion(id, { error: null });
    updateQuestion(id, await getAnswer(server));
  } catch (e) {
    if (server) checkRevoked(e, server);
    updateQuestion(id, { error: e instanceof ApiError ? e.code : 'UNKNOWN' });
  } finally {
    useAskState.setState({ runningId: null });
    void queryClient.invalidateQueries({ queryKey: [USAGE] });
  }
}

async function send(server: Server, row: Question, prepare: Prepare): Promise<Answer> {
  await prepare();
  try {
    const answered = await askQuestion(server, { id: row.id, conversationId: row.conversationId, question: row.question });
    if (!answered.answer) throw new ApiError('ASSISTANT_FAILED', 0, null);
    return { answer: answered.answer, mealSuggestions: fromAnswer(answered) };
  } catch (e) {
    // 앞서 보낸 같은 질문에 아직 답하는 중이다.
    if (e instanceof ApiError && e.code === 'QUESTION_IN_PROGRESS') return findAnswer(server, row);
    throw e;
  }
}

/** 서버가 만든 답을 찾는다. 아직 답하는 중이면 끝날 때까지 다시 확인한다. */
async function findAnswer(server: Server, { id, conversationId }: Question): Promise<Answer> {
  for (let i = 0; i < CHECKS; i++) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, CHECK_MS));
    const found = (await readConversation(server, conversationId)).questions.find((q) => q.id === id);
    if (found?.status === 'ANSWERED' && found.answer) return { answer: found.answer, mealSuggestions: fromAnswer(found) };
    if (!found) throw new ApiError('NOT_SENT', 0, null);
    if (found.status !== 'RUNNING') throw new ApiError('ASSISTANT_FAILED', 0, null);
  }
  throw new ApiError('ASSISTANT_TIMEOUT', 0, null);
}

export function checkRevoked(e: unknown, server: Server): void {
  if (e instanceof ApiError && e.code === 'UNAUTHORIZED' && getConnection()?.server.token === server.token) setRevoked();
}

const USAGE = 'assistant-usage';

/** 이번 달 사용량. 화면을 열 때마다 서버에 묻는다. */
export const assistantUsageQuery = (server: Server | null) =>
  queryOptions({
    queryKey: [USAGE, server?.url],
    enabled: server !== null,
    staleTime: 0,
    queryFn: async () => {
      try {
        return await readAssistantUsage(server!);
      } catch (e) {
        checkRevoked(e, server!);
        throw e;
      }
    },
  });
