import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const NATIVE = 'modules/rest-alert/android/src/main';
const read = (path: string) => readFileSync(path, 'utf8');
const channels = read(`${NATIVE}/java/dev/soebap/restalert/RestAlertChannels.kt`);

const kinds = [...channels.matchAll(/^ {2}[A-Z_]+\("(\w+)", (\d+), "[^"]+", \S+ "(\w+)", "([\w-]+)", "([\w-]+)"\),$/gm)].map(
  ([, key, id, sound, soundChannel, vibrateChannel]) => ({ key, id, sound, ids: [soundChannel, vibrateChannel] }),
);

test('JS 가 쓰는 휴식 알림의 종류가 네이티브에 모두 있다', () => {
  const type = read('src/shared/notifications/rest-alert.ts').match(/type RestAlertKind = (.+);/)![1]!;
  expect(kinds.map((k) => `'${k.key}'`).join(' | ')).toBe(type);
});

test('휴식 알림마다 소리 파일이 있고, 소리 채널과 진동 채널이 겹치지 않는다', () => {
  for (const { sound } of kinds) expect(existsSync(`${NATIVE}/res/raw/${sound}.wav`)).toBe(true);
  const ids = kinds.flatMap((k) => k.ids);
  expect(new Set(ids).size).toBe(6);
  // 지우는 예전 id 를 다시 쓰면 알림이 나오지 않는다.
  const removed = channels.match(/listOf\(([^)]*)\)\.forEach/)![1]!;
  for (const id of ids) expect(removed).not.toContain(`"${id}"`);
});

test('앱을 보고 있을 때의 휴식 끝 알림은 아닐 때의 것을 대신한다', () => {
  const idOf = (key: string) => kinds.find((k) => k.key === key)?.id;
  expect(idOf('endOpen')).toBe(idOf('end'));
  expect(idOf('warning')).not.toBe(idOf('end'));
});
