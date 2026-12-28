import { nameKey } from './name';

const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
/** 받침의 순서대로, 그 받침이 다음 글자의 첫소리일 때의 자모. 겹받침은 따지지 않는다. */
const FINALS = ' ㄱㄲ ㄴ  ㄷㄹ       ㅁㅂ ㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const FINAL_COUNT = 28;
const FIRST_SYLLABLE = 0xac00;

const searchKey = (text: string) => nameKey(text).replace(/\s/g, '');

/** 한글 글자의 번호. 한글 글자가 아니면 -1 */
const syllable = (char: string) => (/[가-힣]/.test(char) ? char.charCodeAt(0) - FIRST_SYLLABLE : -1);

function sameChar(char: string, typed: string): boolean {
  if (char === typed) return true;
  const at = syllable(char);
  return at >= 0 && INITIALS[Math.floor(at / (21 * FINAL_COUNT))] === typed;
}

/** 아직 다 치지 않은 마지막 글자까지 맞는지. "벤ㅊ", "베", "벤칲"은 모두 "벤치프레스"를 치는 중이다. */
function startsWithTyped(name: string, typed: string): boolean {
  const last = typed.length - 1;
  for (let i = 0; i < last; i++) if (!sameChar(name[i] ?? '', typed[i]!)) return false;
  const [char, next] = [name[last] ?? '', name[last + 1] ?? ''];
  if (sameChar(char, typed[last]!)) return true;
  const [at, want] = [syllable(char), syllable(typed[last]!)];
  if (at < 0 || want < 0) return false;
  const final = want % FINAL_COUNT;
  if (final === 0) return at - (at % FINAL_COUNT) === want;
  return at === want - final && FINALS[final] !== ' ' && sameChar(next, FINALS[final]!);
}

/** 이름의 일부나 첫소리로 찾는다. 공백과 대소문자는 따지지 않고, 찾는 말이 없으면 모두 맞는다. */
export function matchesSearch(name: string, query: string): boolean {
  const [key, typed] = [searchKey(name), searchKey(query)];
  if (typed === '') return true;
  return Array.from({ length: key.length }, (_, i) => key.slice(i)).some((rest) => startsWithTyped(rest, typed));
}
