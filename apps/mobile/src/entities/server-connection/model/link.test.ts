import { expect, test } from 'vitest';

import { normalizeCode, normalizeServerUrl, parsePairLink } from './link';

test('QR 에서 주소와 코드를 읽는다', () => {
  expect(parsePairLink('soebap://pair?url=https%3A%2F%2Fsoebap.example&code=7K3M9QX2TB', false)).toEqual({ url: 'https://soebap.example', code: '7K3M9QX2TB' });
  expect(parsePairLink('soebap://pair?code=7k3m9qx2tb&url=http%3A%2F%2F10.0.2.2%3A8080%2F', true)).toEqual({ url: 'http://10.0.2.2:8080', code: '7K3M9QX2TB' });
});

test('다른 QR 이거나 값이 빠졌거나 http 면 받지 않는다', () => {
  for (const text of [
    'https://soebap.example', 'soebap://pair', 'soebap://pair?url=https%3A%2F%2Fa.example', 'soebap://pair?url=%E0%A4%A&code=A',
    'soebap://pair?url=http%3A%2F%2Fsoebap.example&code=A', 'soebap://pair?url=javascript%3Aalert(1)&code=A',
  ]) {
    expect(parsePairLink(text, false)).toBeNull();
  }
});

test('직접 적은 주소와 코드를 다듬는다', () => {
  expect(normalizeServerUrl(' soebap.example/ ', false)).toBe('https://soebap.example');
  expect(normalizeServerUrl('https://user@soebap.example', false)).toBeNull();
  expect(normalizeServerUrl('', false)).toBeNull();
  expect(normalizeCode(' 7k3m-9qx2 tb')).toBe('7K3M9QX2TB');
});
