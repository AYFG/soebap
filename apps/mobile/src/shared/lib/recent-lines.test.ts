import { expect, test } from 'vitest';

import { recentLines } from './recent-lines';

test('S16 자리가 모자라면 제목을 두고 오래된 줄부터 뺀다', () => {
  expect(recentLines('앞 세트', ['1', '2', '3'], 4)).toEqual(['앞 세트', '1', '2', '3']);
  expect(recentLines('앞 세트', ['1', '2', '3', '4', '5'], 4.9)).toEqual(['앞 세트', '3', '4', '5']);
  expect(recentLines('앞 세트', ['1', '2'], 2)).toEqual(['앞 세트', '2']);
});

test('S16 끝낸 세트가 없거나 한 줄도 들어가지 않으면 제목도 두지 않는다', () => {
  expect(recentLines('앞 세트', [], 5)).toEqual([]);
  expect(recentLines('앞 세트', ['1'], 1.9)).toEqual([]);
  expect(recentLines('앞 세트', ['1'], -1)).toEqual([]);
});
