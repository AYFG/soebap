import type { Connection } from '../api/connection';

/** 설정에 보일 서버 연결 상태 */
export function connectionState(connection: Connection | null): string {
  if (!connection) return '안 함';
  if (connection.revoked) return '끊김';
  return connection.importStep === 'ASK' ? '확인 필요' : '연결됨';
}
