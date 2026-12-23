import { deleteQuestions, listQuestions, type Question } from '@/entities/question';
import { getConnection } from '@/entities/server-connection';
import { ApiError, eraseConversation } from '@/shared/api';

import { checkRevoked, useAskState } from './ask';

/** 아직 답을 받지 못한 질문 */
export const isWaiting = (q: Pick<Question, 'answer' | 'error'>): boolean => q.answer === null && q.error === null;

/** 대화를 서버와 휴대폰에서 지운다. 서버에서 지우지 못하면 던지고 휴대폰에도 남긴다. 연결하지 않았으면 휴대폰에서만 지운다. */
export async function deleteConversation(id: string): Promise<void> {
  if (useAskState.getState().deleting) return;
  const connection = getConnection();
  if (connection && !connection.revoked) {
    // 답을 기다리는 대화를 지우면 늦게 온 답이 서버에 새 대화로 남을 수 있다.
    if (listQuestions(id).some(isWaiting)) throw new ApiError('QUESTION_IN_PROGRESS', 409, null);
    useAskState.setState({ deleting: true });
    try {
      await eraseConversation(connection.server, id);
    } catch (e) {
      checkRevoked(e, connection.server);
      throw e;
    } finally {
      useAskState.setState({ deleting: false });
    }
  }
  deleteQuestions(id);
}
