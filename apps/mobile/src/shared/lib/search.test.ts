import { expect, test } from 'vitest';

import { matchesSearch } from './search';

const NAMES = ['벤치프레스', '인클라인 벤치프레스', '덤벨 플라이', '스쿼트', 'T바 로우'];
const find = (query: string) => NAMES.filter((name) => matchesSearch(name, query));

test('R9 이름의 일부로 찾고, 공백과 대소문자는 따지지 않는다', () => {
  expect(find('벤치')).toEqual(['벤치프레스', '인클라인 벤치프레스']);
  expect(find('인클라인벤치')).toEqual(['인클라인 벤치프레스']);
  expect(find(' 덤 벨플 ')).toEqual(['덤벨 플라이']);
  expect(find('t바')).toEqual(['T바 로우']);
});

test('R9 첫소리로 찾는다', () => {
  expect(find('ㅂㅊㅍ')).toEqual(['벤치프레스', '인클라인 벤치프레스']);
  expect(find('ㄷㅂㅍ')).toEqual(['덤벨 플라이']);
  expect(find('스ㅋ')).toEqual(['스쿼트']);
});

test('글자를 치는 중에도 결과가 사라지지 않는다', () => {
  for (const typing of ['ㅂ', '베', '벤', '벤ㅊ', '벤치', '벤칲', '벤치프']) expect(find(typing)).toContain('벤치프레스');
  // 마지막 글자가 아니면 다 친 것으로 본다.
  expect(find('베치')).toEqual([]);
});

test('찾는 말이 없으면 모두 보이고, 맞는 것이 없으면 비어 있다', () => {
  expect(find('')).toEqual(NAMES);
  expect(find('  ')).toEqual(NAMES);
  expect(find('수영')).toEqual([]);
  expect(find('벤치프레스머신')).toEqual([]);
});
