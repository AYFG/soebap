import { ApiError } from '@/shared/api';

/** 화면에 보여줄 말. 무엇이 안 됐는지와 다음에 할 일을 적는다. */
export function describeError(error: unknown): string {
  if (!(error instanceof ApiError)) return '기록을 저장하지 못했습니다. 앱을 새 버전으로 바꾼 뒤 다시 하세요.';
  switch (error.code) {
    case 'NETWORK':
    case 'TIMEOUT':
      return '서버에 닿지 않습니다. 인터넷 연결과 서버 주소를 확인하세요.';
    case 'PAIRING_CODE_INVALID':
      return '등록 코드가 틀렸거나 시간이 지났습니다. 서버의 연결 화면에서 새 코드를 만드세요.';
    case 'UNAUTHORIZED':
      return '서버가 이 휴대폰을 받지 않습니다. 다시 연결하세요.';
    case 'TOO_MANY_ATTEMPTS':
      return `시도가 너무 많습니다. ${error.retryAfterSeconds ?? 60}초 뒤에 다시 하세요.`;
    case 'UNKNOWN':
      return error.status >= 500 ? '서버에 문제가 있습니다. 잠시 뒤에 다시 하세요.' : '쇠밥 서버의 답이 아닙니다. 주소를 확인하세요.';
    default:
      return `서버가 요청을 처리하지 못했습니다. (${error.code})`;
  }
}
