const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// 구글 백업과 새 휴대폰으로 옮기기에 기록 DB 만 넣는다. 적은 것만 들어가므로 서버 토큰과 음식 사진은 빠진다.
// 사진까지 넣으면 25MB 를 넘어 기록도 백업되지 않는다.
const DATABASE = '<include domain="file" path="SQLite" />';

const FILES = {
  // 안드로이드 11 이하
  'backup_rules.xml': `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
  ${DATABASE}
</full-backup-content>
`,
  // 안드로이드 12 이상
  'data_extraction_rules.xml': `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    ${DATABASE}
  </cloud-backup>
  <device-transfer>
    ${DATABASE}
  </device-transfer>
</data-extraction-rules>
`,
};

module.exports = (config) => {
  config = withAndroidManifest(config, (mod) => {
    const { $ } = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    $['android:allowBackup'] = 'true';
    $['android:fullBackupContent'] = '@xml/backup_rules';
    $['android:dataExtractionRules'] = '@xml/data_extraction_rules';
    return mod;
  });
  return withDangerousMod(config, [
    'android',
    (mod) => {
      const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(dir, { recursive: true });
      for (const [name, xml] of Object.entries(FILES)) fs.writeFileSync(path.join(dir, name), xml);
      return mod;
    },
  ]);
};
