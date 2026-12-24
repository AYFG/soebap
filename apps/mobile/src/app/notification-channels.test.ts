import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

test('휴식 알림의 채널은 네이티브에서 만든 id 와 같고 소리 파일이 있다', () => {
  const plugin = read('plugins/with-rest-sounds.js');
  const made = [...plugin.matchAll(/channel\("([^"]+)", "[^"]+", \w+, "([^"]+)"/g)].map(([, id, sound]) => ({ id, sound }));
  const used = [...read('src/shared/notifications/index.ts').matchAll(/^ {2}rest\w+: '([^']+)',$/gm)].map(([, id]) => id);
  expect(made.map((c) => c.id).sort()).toEqual(used.sort());
  expect(made).toHaveLength(3);
  for (const { sound } of made) expect(existsSync(`assets/sounds/${sound}.wav`)).toBe(true);
  // 지우는 예전 id 를 다시 쓰면 알림이 나오지 않는다.
  const removed = plugin.match(/listOf\(([^)]*)\)\.forEach/)![1]!;
  for (const { id } of made) expect(removed).not.toContain(`"${id}"`);
});
