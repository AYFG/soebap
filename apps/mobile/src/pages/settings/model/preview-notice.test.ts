import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

import { PREVIEW_NOTICE } from './preview-notice';

test('미리 듣기가 돌려주는 결과마다 안내가 있고, 소리가 났을 때만 비어 있다', () => {
  const native = readFileSync('modules/rest-alert/android/src/main/java/dev/soebap/restalert/RestAlert.kt', 'utf8');
  const preview = native.slice(native.indexOf('fun RestSound.preview'), native.indexOf('private fun alarmIntent'));
  const results = [...preview.matchAll(/(?:-> |^ +)"(\w+)"$/gm)].map(([, result]) => result!);
  expect(results.sort()).toEqual(Object.keys(PREVIEW_NOTICE).sort());
  expect(Object.entries(PREVIEW_NOTICE).filter(([, notice]) => notice === null)).toEqual([['played', null]]);
});
