import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { expect, test } from 'vitest';

import config from '../../../tailwind.config.js';

test('글자 굵기는 글꼴 파일로만 정하고 fontWeight 를 함께 넣지 않는다', async () => {
  const content = [{ raw: 'font-regular font-semibold font-black' }];
  const { css } = await postcss([tailwindcss({ ...config, content })]).process('@tailwind utilities', { from: undefined });
  expect(css).toContain('font-family: Pretendard-ExtraBold');
  expect(css).toContain('font-family: Pretendard-SemiBold');
  expect(css).not.toContain('font-weight');
});
