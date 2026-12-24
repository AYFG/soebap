/** 칼로리와 영양소의 자동 계산을 알리는 말. 화면의 문구는 모두 여기에서 고친다. */
export const ESTIMATE_TEXTS = {
  /** 음식 이름 칸 아래 */
  nameHelp: "이름만 적어도 됩니다. 양은 '계란 2개', '밥 1공기'처럼 적거나 g으로 적으세요.",
  /** 네 칸의 위 */
  blankHelp: '비워 두면 AI가 이름과 양으로 계산합니다.',
  /** 비어 있는 칸 안. 반 폭 칸이라 짧아야 한다. */
  placeholder: '자동 계산',
  loading: '계산 중',
  /** 추정한 값 옆 */
  mark: 'AI 추정',
  /** 일부만 추정한 음식 */
  partMark: '일부 AI 추정',
  asking: '계산하는 중입니다. 기다리지 않고 저장해도 됩니다.',
  askAgain: '직접 적은 값은 그대로 두었습니다. 다시 계산할까요?',
  again: '다시 계산',
  fillBlanks: '빈 칸 계산',
  /** 목록에서 뒤에서 채우는 음식 */
  running: '계산하는 중',
  waiting: '계산을 기다리는 중',
  /** 계산하지 못한 까닭. 서버의 code 또는 NOT_CONNECTED, NEED_GRAMS, UNKNOWN_FOOD, OLD_SERVER */
  failures: {
    NOT_CONNECTED: '서버에 연결되어 있지 않아 계산하지 못했습니다. 연결하면 계산합니다.',
    NEED_GRAMS: '중량(g)을 적으면 계산합니다.',
    UNKNOWN_FOOD: '모르는 음식이라 계산하지 못했습니다.',
    OLD_SERVER: '서버를 새 버전으로 올려야 계산할 수 있습니다.',
    ESTIMATE_NOT_CONFIGURED: '서버에 Claude API 키가 없어 계산할 수 없습니다.',
    DAILY_LIMIT_REACHED: '오늘 계산할 수 있는 횟수를 다 썼습니다. 내일 이어서 계산합니다.',
    UNAUTHORIZED: '서버가 이 휴대폰을 받지 않습니다. 설정에서 다시 연결하세요.',
    ESTIMATE_BUSY: '서버가 바쁩니다. 잠시 뒤 다시 계산합니다.',
    ESTIMATE_UNAVAILABLE: '지금은 계산할 수 없습니다. 나중에 다시 계산합니다.',
    ESTIMATE_TIMEOUT: '서버의 답이 늦습니다. 나중에 다시 계산합니다.',
    ESTIMATE_FAILED: '지금은 계산할 수 없습니다. 나중에 다시 계산합니다.',
    NETWORK: '서버에 연결되지 않습니다. 나중에 다시 계산합니다.',
    TIMEOUT: '서버의 답이 늦습니다. 나중에 다시 계산합니다.',
  } as Record<string, string>,
  failed: '계산하지 못했습니다.',
} as const;

/** '닭가슴살로', '밥으로'. 한글이 아니면 '(으)로' */
function withRo(word: string): string {
  const last = word.charCodeAt(word.length - 1) - 0xac00;
  if (!(last >= 0 && last < 11_172)) return `${word}(으)로`;
  return `${word}${[0, 8].includes(last % 28) ? '' : '으'}로`;
}

/** '닭가슴살로 계산 · 1인분 약 210g 기준'. 적은 그대로 계산했으면 null */
export function describeBasis(amountLabel: string, { grams, understoodAs }: { grams: number | null; understoodAs: string | null }): string | null {
  const parts = [understoodAs ? `${withRo(understoodAs)} 계산` : null, grams ? `${amountLabel} 약 ${grams}g 기준` : null].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}
