const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// 상태 표시줄 아이콘. 시스템이 모양만 쓰고 색은 무시하므로 흰 단색 그림을 화면 밀도마다 둔다. 이름은 src/shared/notifications 와 같아야 한다.
const DENSITIES = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];

module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    (mod) => {
      const { projectRoot, platformProjectRoot } = mod.modRequest;
      for (const density of DENSITIES) {
        const dir = path.join(platformProjectRoot, `app/src/main/res/drawable-${density}`);
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(path.join(projectRoot, `assets/notification/${density}.png`), path.join(dir, 'ic_notification.png'));
      }
      return mod;
    },
  ]);
