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

/** 서버의 기록이나 대화를 지우지 못했을 때 */
export function describeEraseError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 404 || error.status === 405) return '서버에 지우는 기능이 없어 지우지 못했습니다. 서버를 새 버전으로 바꾼 뒤 다시 하세요.';
    if (error.code === 'UNAUTHORIZED') return '이미 연결이 끊긴 휴대폰이라 서버에 지우라고 할 수 없습니다. 휴대폰의 기록은 그대로입니다.';
    if (error.status < 400) return '서버의 답을 받지 못해 지웠는지 알 수 없습니다. 인터넷 연결을 확인하고 다시 하세요. 휴대폰의 기록은 그대로입니다.';
    return `${describeError(error)} 휴대폰의 기록은 그대로입니다.`;
  }
  return '지우지 못했습니다. 앱을 다시 연 뒤 다시 하세요.';
}
