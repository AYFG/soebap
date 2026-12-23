export const EXAMPLES = ['이번 주 운동량 어때?', '벤치프레스가 늘고 있어?', '요즘 체중이 목표대로 가고 있어?', '오늘 뭘 더 먹으면 좋을까?'];

/** 다시 보내도 결과가 같은 오류 */
const FINAL = ['ASSISTANT_NOT_CONFIGURED', 'MONTHLY_LIMIT_REACHED', 'UNAUTHORIZED'];

export const canRetry = (code: string): boolean => !FINAL.includes(code);

/** 답을 받지 못한 까닭과 다음에 할 일 */
export function describeAskError(code: string): string {
  switch (code) {
    case 'ASSISTANT_NOT_CONFIGURED':
      return '서버에서 Claude를 쓸 수 없습니다. 서버의 API 키와 크레딧을 확인하세요.';
    case 'MONTHLY_LIMIT_REACHED':
      return '이번 달 한도를 다 썼습니다. 다음 달에 다시 물을 수 있습니다.';
    case 'UNAUTHORIZED':
      return '서버가 이 휴대폰을 받지 않습니다. 설정에서 다시 연결하세요.';
    case 'ASSISTANT_BUSY':
      return '서버가 다른 질문에 답하고 있습니다. 잠시 뒤에 다시 물어보세요.';
    case 'ASSISTANT_UNAVAILABLE':
      return '지금은 Claude에 연결할 수 없습니다. 잠시 뒤에 다시 물어보세요.';
    case 'ASSISTANT_FAILED':
      return '답을 만들지 못했습니다. 다시 묻거나 질문을 바꿔 보세요.';
    case 'ASSISTANT_TIMEOUT':
      return '시간 안에 답하지 못했습니다. 다시 묻거나 기간을 좁혀 물어보세요.';
    case 'NETWORK':
    case 'TIMEOUT':
      return '서버의 답을 받지 못했습니다. 인터넷 연결을 확인하고 다시 물어보세요.';
    case 'NOT_SENT':
    case 'CONVERSATION_NOT_FOUND':
      return '질문이 서버에 전해지지 않았습니다. 다시 물어보세요.';
    default:
      return `서버에 문제가 있어 답하지 못했습니다. (${code})`;
  }
}
