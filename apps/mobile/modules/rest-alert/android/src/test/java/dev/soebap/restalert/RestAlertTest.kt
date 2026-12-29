package dev.soebap.restalert

import android.app.AlarmManager
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.VibrationAttributes
import android.os.Vibrator
import androidx.test.core.app.ApplicationProvider
import com.google.common.collect.ImmutableList
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.AudioDeviceInfoBuilder
import org.robolectric.shadows.ShadowMediaPlayer
import org.robolectric.shadows.util.DataSource

/** 휴식 알림을 예약하고 지우는 것과, 울리는 순간의 소리 모드마다 무엇을 하는지. docs/product.md 의 타이머 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class RestAlertTest {
  private val app = ApplicationProvider.getApplicationContext<Application>()
  private val audio = app.getSystemService(AudioManager::class.java)
  private val alarms = shadowOf(app.getSystemService(AlarmManager::class.java))
  private val notifications = app.getSystemService(NotificationManager::class.java)
  private val vibrator = shadowOf(app.getSystemService(Vibrator::class.java))

  @Before
  fun setUp() {
    notifications.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
    shadowOf(notifications).setNotificationsEnabled(true)
    createRestChannels(app)
    route(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER)
  }

  private fun alert(kind: RestAlertKind) = RestAlert(kind, "휴식 끝", "벤치프레스", 60_000)

  private fun device(type: Int): AudioDeviceInfo = AudioDeviceInfoBuilder.newBuilder().setType(type).build()

  /** 소리가 [types] 로 나가고, 그 밖에 스피커도 달려 있다. */
  private fun route(vararg types: Int) {
    val routed = types.map(::device)
    shadowOf(audio).setOutputDevices(routed + device(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER))
    shadowOf(audio).setAudioDevicesForAttributes(REST_AUDIO, ImmutableList.copyOf(routed))
  }

  private fun ring(mode: Int, kind: RestAlertKind = RestAlertKind.END) {
    audio.ringerMode = mode
    alert(kind).ring(app)
  }

  private fun shown(kind: RestAlertKind = RestAlertKind.END): Notification? = shadowOf(notifications).getNotification(kind.notificationId)

  private fun soundService() = shadowOf(app).nextStartedService?.component?.className

  @Test
  fun `T4 알림마다 정한 시각에 알람 시계로 예약하고, 끝 알림은 나중 것 하나만 남긴다`() {
    alert(RestAlertKind.WARNING).schedule(app, 1_000)
    alert(RestAlertKind.END).schedule(app, 11_000)
    alert(RestAlertKind.END_OPEN).schedule(app, 12_000)
    assertEquals(listOf(1_000L, 12_000L), alarms.scheduledAlarms.map { it.alarmClockInfo!!.triggerTime }.sorted())
    val last = alarms.scheduledAlarms.maxBy { it.alarmClockInfo!!.triggerTime }
    assertEquals(RestAlertKind.END_OPEN, RestAlert.from(shadowOf(last.operation).savedIntent).kind)
  }

  @Test
  fun `지우면 그 알림의 예약과 떠 있는 알림만 없어진다`() {
    for (kind in listOf(RestAlertKind.WARNING, RestAlertKind.END)) {
      alert(kind).schedule(app, 1_000)
      ring(AudioManager.RINGER_MODE_NORMAL, kind)
    }
    RestAlertKind.WARNING.cancel(app)
    assertEquals(1, alarms.scheduledAlarms.size)
    assertNull(shown(RestAlertKind.WARNING))
    assertEquals("rest-end-sound", shown()?.channelId)
    // 앱을 보고 있을 때의 것으로 지워도 같은 알림이다.
    RestAlertKind.END_OPEN.cancel(app)
    assertTrue(alarms.scheduledAlarms.isEmpty())
    assertNull(shown())
  }

  @Test
  fun `T6 소리 모드에서는 소리와 진동을 모두 시스템에 맡긴다`() {
    route(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP)
    ring(AudioManager.RINGER_MODE_NORMAL)
    assertEquals("rest-end-sound", shown()?.channelId)
    assertNull(soundService())
    assertFalse(vibrator.isVibrating)
  }

  @Test
  fun `T6 진동 모드에서는 진동 채널로 알리고, 이어폰이 없으면 소리를 내지 않는다`() {
    ring(AudioManager.RINGER_MODE_VIBRATE)
    assertEquals("rest-end-vibrate", shown()?.channelId)
    assertNull(soundService())
  }

  @Test
  fun `T6 진동 모드에서 이어폰으로 듣고 있으면 이어폰으로 소리를 내는 서비스를 켠다`() {
    route(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP)
    ring(AudioManager.RINGER_MODE_VIBRATE)
    assertEquals(RestSoundService::class.java.name, soundService())
  }

  @Test
  fun `이어폰이 있어도 소리가 스피커로 나가는 중이면 진동만 한다`() {
    route(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BUILTIN_SPEAKER)
    ring(AudioManager.RINGER_MODE_VIBRATE)
    assertEquals("rest-end-vibrate", shown()?.channelId)
    assertNull(soundService())
  }

  @Test
  fun `T6 무음 모드에서는 이어폰이 있어도 소리 없이 직접 진동한다`() {
    route(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP)
    ring(AudioManager.RINGER_MODE_SILENT)
    assertEquals("rest-end-vibrate", shown()?.channelId)
    assertNull(soundService())
    assertTrue(vibrator.isVibrating)
    assertEquals(VibrationAttributes.USAGE_ALARM, (vibrator.vibrationAttributesFromLastVibration as VibrationAttributes).usage)
  }

  @Test
  fun `T7 방해 금지 중이거나 알림이 꺼져 있으면 직접 소리나 진동을 내지 않는다`() {
    route(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP)
    notifications.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
    ring(AudioManager.RINGER_MODE_SILENT)
    ring(AudioManager.RINGER_MODE_VIBRATE)
    notifications.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
    shadowOf(notifications).setNotificationsEnabled(false)
    ring(AudioManager.RINGER_MODE_SILENT)
    ring(AudioManager.RINGER_MODE_VIBRATE)
    assertFalse(vibrator.isVibrating)
    assertNull(soundService())
  }

  @Test
  fun `T5 화면을 덮는 것은 앱을 떠났을 때의 휴식 끝뿐이고, 진동 채널에는 소리가 없다`() {
    val high =
      RestAlertKind.entries.filter { kind ->
        val sound = kind.channelFor(app, AudioManager.RINGER_MODE_NORMAL)
        val vibrate = kind.channelFor(app, AudioManager.RINGER_MODE_VIBRATE)
        assertEquals(kind.soundUri(app), sound.sound)
        assertNull(vibrate.sound)
        assertTrue(sound.shouldVibrate() && vibrate.shouldVibrate())
        assertTrue(vibrate.vibrationPattern.sum() > sound.vibrationPattern.sum())
        assertEquals(sound.importance, vibrate.importance)
        sound.importance == NotificationManager.IMPORTANCE_HIGH
      }
    assertEquals(listOf(RestAlertKind.END), high)
  }

  @Test
  fun `미리 듣기는 모드마다 진동하고, 소리가 나지 않으면 까닭을 돌려준다`() {
    val kind = RestAlertKind.END
    ShadowMediaPlayer.addMediaInfo(DataSource.toDataSource(app as Context, kind.soundUri(app)), ShadowMediaPlayer.MediaInfo(1_000, 0))
    val sound = RestSound(app)
    fun preview(mode: Int): String {
      audio.ringerMode = mode
      vibrator.setHasVibrator(true)
      return sound.preview(app, kind).also { assertTrue(vibrator.isVibrating) }
    }
    audio.setStreamVolume(AudioManager.STREAM_MUSIC, 5, 0)
    assertEquals("played", preview(AudioManager.RINGER_MODE_NORMAL))
    assertEquals("vibrateMode", preview(AudioManager.RINGER_MODE_VIBRATE))
    assertEquals("silentMode", preview(AudioManager.RINGER_MODE_SILENT))
    route(AudioDeviceInfo.TYPE_WIRED_HEADSET)
    assertEquals("played", preview(AudioManager.RINGER_MODE_VIBRATE))
    audio.setStreamVolume(AudioManager.STREAM_MUSIC, 0, 0)
    assertEquals("volumeZero", preview(AudioManager.RINGER_MODE_NORMAL))
  }
}
