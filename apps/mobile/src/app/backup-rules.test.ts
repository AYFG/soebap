import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const require = createRequire(import.meta.url);
type Mods = { mods: { android: Record<'dangerous' | 'manifest', (config: unknown) => Promise<unknown>> } };

test('D1 구글 백업과 새 휴대폰으로 옮기기에 기록 DB 만 넣는다', async () => {
  const root = mkdtempSync(join(tmpdir(), 'soebap-'));
  try {
    const plugin = require('../../plugins/with-backup-rules') as (config: object) => Mods;
    const config = plugin({ name: '쇠밥', slug: 'soebap' });
    const app = { $: { 'android:name': '.MainApplication' } as Record<string, string> };
    const modRequest = { platformProjectRoot: root };
    await config.mods.android.manifest({ ...config, modRequest, modResults: { manifest: { application: [app] } } });
    await config.mods.android.dangerous({ ...config, modRequest });
    expect(app.$).toMatchObject({
      'android:allowBackup': 'true',
      'android:fullBackupContent': '@xml/backup_rules',
      'android:dataExtractionRules': '@xml/data_extraction_rules',
    });
    const rules = (name: string) => readFileSync(join(root, 'app/src/main/res/xml', name), 'utf8').match(/<(?!\?|\/)[^>]+>/g);
    const database = '<include domain="file" path="SQLite" />';
    expect(rules('backup_rules.xml')).toEqual(['<full-backup-content>', database]);
    expect(rules('data_extraction_rules.xml')).toEqual(['<data-extraction-rules>', '<cloud-backup>', database, '<device-transfer>', database]);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test('보안 저장소의 백업 규칙이 덮어쓰지 않는다', () => {
  const { expo } = require('../../app.json') as { expo: { plugins: unknown[] } };
  expect(expo.plugins).toContainEqual(['expo-secure-store', { configureAndroidBackup: false }]);
  expect(expo.plugins).toContain('./plugins/with-backup-rules');
});
