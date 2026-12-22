const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// 상태 표시줄 아이콘. 시스템이 모양만 쓰고 색은 무시하므로 벡터 하나로 둔다. 이름은 src/shared/notifications 와 같아야 한다.
const ICON = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFFFF"
      android:pathData="M2,11h20v2h-20z M5,5h3v14h-3z M16,5h3v14h-3z" />
</vector>
`;

module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    (mod) => {
      const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/drawable');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'ic_notification.xml'), ICON);
      return mod;
    },
  ]);
