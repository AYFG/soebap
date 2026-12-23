import { deleteQuestions } from '@/entities/question';
import { getConnection } from '@/entities/server-connection';
import { eraseConversation } from '@/shared/api';

import { checkRevoked, useAskState } from './ask';

/** 대화를 서버와 휴대폰에서 지운다. 서버에서 지우지 못하면 던지고 휴대폰에도 남긴다. 연결하지 않았으면 휴대폰에서만 지운다. */
export async function deleteConversation(id: string): Promise<void> {
  if (useAskState.getState().deleting) return;
  const connection = getConnection();
  if (connection && !connection.revoked) {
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
