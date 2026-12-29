package dev.soebap.restalert

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.net.Uri

/** 휴식 알림의 종류. [notificationId] 가 같은 것끼리는 하나만 예약되고 하나만 보인다. */
enum class RestAlertKind(
  val key: String,
  val notificationId: Int,
  private val label: String,
  private val importance: Int,
  private val sound: String,
  private val soundChannel: String,
  private val vibrateChannel: String,
) {
  // HIGH 만 화면 위를 덮는다. 미리 알릴 때와 앱을 보고 있을 때는 소리와 진동만 낸다.
  WARNING("warning", 1, "휴식 끝 10초 전", NotificationManager.IMPORTANCE_DEFAULT, "rest_warning", "rest-warning", "rest-warning-vibrate"),
  END("end", 2, "휴식 끝", NotificationManager.IMPORTANCE_HIGH, "rest_end", "rest-end-sound", "rest-end-vibrate"),
  END_OPEN("endOpen", 2, "휴식 끝 (앱을 보고 있을 때)", NotificationManager.IMPORTANCE_DEFAULT, "rest_end", "rest-end-sound-open", "rest-end-vibrate-open"),
  ;

  /** 소리 모드에서는 소리와 진동을 모두 시스템에 맡기는 채널, 진동·무음 모드에서는 진동만 있는 채널 */
  fun channelFor(context: Context, ringerMode: Int): NotificationChannel =
    context.getSystemService(NotificationManager::class.java)
      .getNotificationChannel(if (ringerMode == AudioManager.RINGER_MODE_NORMAL) soundChannel else vibrateChannel)

  fun soundUri(context: Context): Uri = Uri.parse("android.resource://${context.packageName}/raw/$sound")

  fun newChannels(context: Context): List<NotificationChannel> {
    fun channel(id: String, name: String, uri: Uri?, vibration: LongArray) =
      NotificationChannel(id, name, importance).apply {
        setSound(uri, REST_AUDIO)
        enableVibration(true)
        vibrationPattern = vibration
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
    val warning = this == WARNING
    return listOf(
      channel(soundChannel, label, soundUri(context), if (warning) longArrayOf(0, 150) else longArrayOf(0, 300, 200, 300)),
      // 진동만으로 알아채야 하므로 더 길게 울린다.
      channel(
        vibrateChannel,
        "$label · 진동과 무음 모드",
        null,
        if (warning) longArrayOf(0, 400) else longArrayOf(0, 600, 200, 600, 200, 600),
      ),
    )
  }

  companion object {
    fun of(key: String) = entries.first { it.key == key }
  }
}

/** 길 안내와 같은 길. 음악과 같은 음량으로, 이어폰을 꽂았으면 이어폰에서만, 음악을 잠깐 줄이고 들린다. */
val REST_AUDIO: AudioAttributes =
  AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
    .build()

/** 채널의 소리와 진동은 만든 뒤에 바꿀 수 없다. 바꾸려면 id 도 바꾸고 예전 id 는 여기서 지운다. 지운 id 는 다시 쓰지 않는다. */
fun createRestChannels(context: Context) {
  val manager = context.getSystemService(NotificationManager::class.java)
  manager.createNotificationChannels(RestAlertKind.entries.flatMap { it.newChannels(context) })
  listOf("rest-end", "rest-end-open").forEach(manager::deleteNotificationChannel)
}
