import { readFileSync } from 'node:fs';

import { getTableColumns } from 'drizzle-orm';
import openapiTS, { astToString, COMMENT_HEADER, type OpenAPI3 } from 'openapi-typescript';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

import { toRecord } from '@/entities/sync-record/model/convert';
import { LIMITS } from '@/entities/sync-record/model/limits';
import * as api from '@/shared/api/client';
import { SYNC_TABLES } from '@/shared/db';

// 서버가 만든 계약. 계약이 바뀌었는데 앱이 따라가지 않으면 여기에서 실패한다.
const contract = JSON.parse(readFileSync('../../docs/openapi.json', 'utf8')) as {
  paths: Record<string, Record<string, unknown>>;
  components: { schemas: Record<string, Schema> };
};
type Schema = { properties: Record<string, { type?: string | string[]; enum?: (string | null)[]; $ref?: string; description?: string; format?: string; minimum?: number; maximum?: number; maxLength?: number }>; required?: string[] };

test('앱의 타입은 지금 계약에서 만든 것이다 (다르면 npm run api:generate)', async () => {
  const generated = COMMENT_HEADER + astToString(await openapiTS(contract as unknown as OpenAPI3));
  expect(readFileSync('src/shared/api/schema.d.ts', 'utf8')).toBe(generated);
}, 30_000);

test.each(SYNC_TABLES.map((t) => [t.type, t.table] as const))('%s 의 칸은 계약의 필드와 같다', (type, table) => {
  const record = Object.values(contract.components.schemas).find((s) => s.properties?.type?.enum?.[0] === type && s.properties.data);
  const data = contract.components.schemas[record!.properties.data!.$ref!.split('/').at(-1)!]!;
  const columns = Object.entries(getTableColumns(table)).filter(([name]) => !['id', 'revision', 'deleted', 'uploadedRevision'].includes(name));

  expect(columns.map(([name]) => name).sort()).toEqual(Object.keys(data.properties).sort());
  const mustHave = columns.filter(([, c]) => c.notNull).map(([name]) => name);
  expect(mustHave.sort()).toEqual([...(data.required ?? [])].sort());
  for (const [name, column] of columns) {
    const field = data.properties[name]!;
    expect([name, column.enumValues ?? null]).toEqual([name, field.enum?.filter((v) => v !== null) ?? null]);
    const decimals = /소수 (\d)자리까지/.exec(field.description ?? '')?.[1];
    if (decimals) {
      const sent = toRecord(type, { id: 'x', revision: 1, deleted: false, uploadedRevision: 0, [name]: 1.23456 }).data as Record<string, unknown>;
      expect([name, sent[name]]).toEqual([name, Number((1.23456).toFixed(Number(decimals)))]);
    }
    // 가져올 파일을 같은 범위로 검사한다. 빈 글자를 막는 것은 계약의 형식에 나오지 않는다.
    const [min, max] = LIMITS[type][name] ?? [undefined, undefined];
    if (column.dataType === 'number' && field.format !== 'date-time') expect([name, min, max]).toEqual([name, field.minimum, field.maximum ?? 2_147_483_647]);
    if (column.dataType === 'string' && field.maxLength) expect([name, max]).toEqual([name, field.maxLength]);
    const kind = { string: ['string'], number: ['integer', 'number'], boolean: ['boolean'] }[column.dataType as 'string'];
    // 시각은 앱에서 숫자로 두고 보낼 때 글자로 바꾼다.
    const isTime = field.format === 'date-time';
    expect([name, isTime ? ['string'] : kind]).toEqual([name, expect.arrayContaining([[field.type].flat()[0]])]);
  }
});

test('종류를 빠뜨리지 않고 동기화한다', () => {
  const types = Object.values(contract.components.schemas).flatMap((s) => (s.properties?.data && s.properties.revision ? (s.properties.type?.enum ?? []) : []));
  expect([...new Set(types)].sort()).toEqual(SYNC_TABLES.map((t) => t.type as string).sort());
});

const calls: string[] = [];
beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push(`${init.method!.toLowerCase()} ${new URL(url).pathname}`);
    return init.method === 'DELETE' ? new Response(null, { status: 204 }) : new Response('{}');
  });
});
afterAll(() => void vi.unstubAllGlobals());

test('앱이 부르는 주소와 방식이 모두 계약에 있다', async () => {
  const { ApiError: _, ...requests } = api;
  const server = { url: 'https://soebap.example', token: 't' };
  for (const [name, request] of Object.entries(requests)) {
    const first = name === 'pairDevice' ? server.url : server;
    await (request as (...args: unknown[]) => Promise<unknown>)(first, name === 'readConversation' ? 'some-id' : {});
  }
  expect(calls).toHaveLength(Object.keys(requests).length);
  const known = Object.entries(contract.paths).flatMap(([path, methods]) =>
    Object.keys(methods).map((m) => new RegExp(`^${m} ${path.replace(/\{[^}]+\}/g, '[^/]+')}$`)),
  );
  for (const call of calls) expect([call, known.some((k) => k.test(call))]).toEqual([call, true]);
});
