const { withDangerousMod, withMainApplication } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// 휴식 알림의 소리. 알림 소리는 무음·진동 모드에서 나지 않으므로 길 안내와 같은 길로 내보낸다.
// 음악과 같은 음량으로, 이어폰을 꽂았으면 이어폰에서만, 음악을 잠깐 줄이고 들린다.
// 채널의 소리는 만든 뒤에 바꿀 수 없다. 소리를 바꾸려면 id 도 바꾸고 예전 id 는 지운다. id 는 src/shared/notifications 와 같아야 한다.
const CODE = `
  private fun createRestChannels() {
    val manager = getSystemService(android.app.NotificationManager::class.java)
    val audio = android.media.AudioAttributes.Builder()
      .setUsage(android.media.AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
      .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
    fun channel(id: String, name: String, importance: Int, sound: String, vibration: LongArray) =
      android.app.NotificationChannel(id, name, importance).apply {
        setSound(android.net.Uri.parse("android.resource://$packageName/raw/$sound"), audio)
        enableVibration(true)
        vibrationPattern = vibration
        lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
      }
    val end = longArrayOf(0, 300, 200, 300)
    // HIGH 만 화면 위를 덮는다. 미리 알릴 때와 앱을 보고 있을 때는 소리와 진동만 낸다.
    val high = android.app.NotificationManager.IMPORTANCE_HIGH
    val normal = android.app.NotificationManager.IMPORTANCE_DEFAULT
    manager.createNotificationChannels(listOf(
      channel("rest-warning", "휴식 끝 10초 전", normal, "rest_warning", longArrayOf(0, 150)),
      channel("rest-end-sound", "휴식 끝", high, "rest_end", end),
      channel("rest-end-sound-open", "휴식 끝 (앱을 보고 있을 때)", normal, "rest_end", end),
    ))
    listOf("rest-end", "rest-end-open").forEach(manager::deleteNotificationChannel)
  }
`;

const withSounds = (config) =>
  withDangerousMod(config, [
    'android',
    (mod) => {
      const from = path.join(mod.modRequest.projectRoot, 'assets/sounds');
      const to = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/raw');
      fs.mkdirSync(to, { recursive: true });
      for (const file of fs.readdirSync(from)) fs.copyFileSync(path.join(from, file), path.join(to, file));
      return mod;
    },
  ]);

module.exports = (config) =>
  withMainApplication(withSounds(config), (c) => {
    const { contents } = c.modResults;
    if (contents.includes('createRestChannels')) return c;
    const anchor = '  override fun onCreate() {\n    super.onCreate()\n';
    if (!contents.includes(anchor)) throw new Error('MainApplication 의 모양이 바뀌어 휴식 알림 채널을 넣지 못했습니다');
    c.modResults.contents = contents.replace(anchor, `${CODE.slice(1)}\n${anchor}    createRestChannels()\n`);
    return c;
  });
