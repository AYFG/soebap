import { globSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// docs/product.md 의 규칙 번호와 테스트 이름의 번호를 맞춘다.
const [body, list] = readFileSync('../../docs/product.md', 'utf8').split('아직 테스트가 없는 규칙:') as [string, string];
const NUMBER = /`([RSTPCMBHQD]\d+)`/g;
const numbers = (text: string) => [...text.matchAll(NUMBER)].map(([, n]) => n!);

// 설명에 예로 든 번호는 빼고 센다.
const rules = numbers(body.split('## 규칙 번호')[0]!);
const files = [...globSync('src/**/*.test.ts'), ...globSync('modules/*/android/src/test/**/*.kt'), ...globSync('.maestro/*.yaml')];
const tested = new Set(
  files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:['`]|^name: )((?:[RSTPCMBHQD]\d+ )+)/gm)].flatMap(([, n]) => n!.trim().split(' '))),
);

test('규칙 번호는 겹치지 않고, 테스트 이름의 번호는 기획에 있다', () => {
  expect(rules.length).toBeGreaterThan(0);
  expect(new Set(rules).size).toBe(rules.length);
  expect([...tested].filter((n) => !rules.includes(n))).toEqual([]);
});

test('테스트가 없는 규칙의 목록이 실제와 같다', () => {
  expect(numbers(list).sort()).toEqual(rules.filter((n) => !tested.has(n)).sort());
});
