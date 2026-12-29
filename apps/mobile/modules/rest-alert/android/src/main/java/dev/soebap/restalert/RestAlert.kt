package dev.soebap.restalert

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log

private const val KIND = "kind"
private const val TITLE = "title"
private const val BODY = "body"
private const val TIMEOUT = "timeoutAfter"

/** 앱이 꺼져 있어도 울리는 휴식 알림. 내용을 알람에 담아 두므로 울릴 때 JS 도 저장소도 필요 없다. */
data class RestAlert(val kind: RestAlertKind, val title: String, val body: String, val timeoutAfter: Long) {
  fun schedule(context: Context, at: Long) {
    val alarms = context.getSystemService(AlarmManager::class.java)
    val alarm = alarmPendingIntent(context, kind, putInto(alarmIntent(context)), PendingIntent.FLAG_UPDATE_CURRENT)!!
    try {
      // 절전 중에 9분에 한 번만 울리는 제한을 받지 않는 종류
      alarms.setAlarmClock(AlarmManager.AlarmClockInfo(at, openApp(context)), alarm)
    } catch (_: SecurityException) {
      // 정확한 알람을 사용자가 막은 기기. 늦더라도 울린다.
      alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm)
    }
  }

  /**
   * 울리는 순간의 소리 모드로 정한다.
   * - 소리: 소리와 진동을 시스템에 맡긴다.
   * - 진동: 진동한다. 이어폰으로 듣고 있을 때만 이어폰으로 소리도 낸다. 삼성은 진동 모드에서 알림 채널의 소리를 이어폰으로도 내지 않아 직접 재생한다.
   * - 무음: 진동만 한다. 시스템이 알림의 진동을 막으므로 직접 울린다.
   *
   * 방해 금지 중에는 시스템이 하는 대로 둔다.
   */
  fun ring(context: Context) {
    createRestChannels(context)
    val manager = context.getSystemService(NotificationManager::class.java)
    val mode = context.getSystemService(AudioManager::class.java).ringerMode
    val channel = kind.channelFor(context, mode)
    val disturb = manager.currentInterruptionFilter == NotificationManager.INTERRUPTION_FILTER_ALL
    val allowed = disturb && manager.areNotificationsEnabled() && channel.importance != NotificationManager.IMPORTANCE_NONE

    // 한 번만 울리는 알림이라, 앞의 휴식 알림이 남아 있으면 새로 울리지 않는다.
    manager.cancel(kind.notificationId)
    if (allowed && mode == AudioManager.RINGER_MODE_VIBRATE && findEarphones(context) != null) {
      try {
        context.startForegroundService(putInto(Intent(context, RestSoundService::class.java)))
        return
      } catch (e: IllegalStateException) {
        Log.w("RestAlert", "소리를 내지 못해 진동만 합니다", e)
      }
    }
    manager.notify(kind.notificationId, notification(context, channel))
    if (allowed && mode == AudioManager.RINGER_MODE_SILENT) vibrate(context, channel)
  }

  fun notification(context: Context, channel: NotificationChannel): Notification =
    Notification.Builder(context, channel.id)
      .setSmallIcon(context.resources.getIdentifier("ic_notification", "drawable", context.packageName))
      .setContentTitle(title)
      .setContentText(body)
      .setCategory(Notification.CATEGORY_ALARM)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setAutoCancel(true)
      .setOnlyAlertOnce(true)
      .setTimeoutAfter(timeoutAfter)
      .setContentIntent(openApp(context))
      .apply {
        // 서비스의 알림은 그냥 두면 최대 10초 늦게 나온다.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
      }
      .build()

  private fun putInto(intent: Intent) =
    intent.putExtra(KIND, kind.key).putExtra(TITLE, title).putExtra(BODY, body).putExtra(TIMEOUT, timeoutAfter)

  companion object {
    fun from(intent: Intent) =
      RestAlert(
        RestAlertKind.of(intent.getStringExtra(KIND)!!),
        intent.getStringExtra(TITLE).orEmpty(),
        intent.getStringExtra(BODY).orEmpty(),
        intent.getLongExtra(TIMEOUT, 0),
      )
  }
}

fun RestAlertKind.cancel(context: Context) {
  alarmPendingIntent(context, this, alarmIntent(context), PendingIntent.FLAG_NO_CREATE)?.let {
    context.getSystemService(AlarmManager::class.java).cancel(it)
    it.cancel()
  }
  RestSoundService.stop(this)
  context.getSystemService(NotificationManager::class.java).cancel(notificationId)
}

class RestAlertReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) = RestAlert.from(intent).ring(context)
}

// 알람 용도여야 무음 모드에서 화면이 꺼져 있어도 울린다.
@Suppress("DEPRECATION")
private fun vibrate(context: Context, channel: NotificationChannel) {
  if (!channel.shouldVibrate()) return
  context.getSystemService(Vibrator::class.java).vibrate(
    VibrationEffect.createWaveform(channel.vibrationPattern, -1),
    AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build(),
  )
}

/** 설정에서 미리 듣기. 알림 없이, 지금 모드에서 알림이 울릴 때와 같게 진동하고 소리를 낸다. 소리가 나지 않으면 까닭을 돌려준다. */
fun RestSound.preview(context: Context, kind: RestAlertKind): String {
  createRestChannels(context)
  release()
  val audio = context.getSystemService(AudioManager::class.java)
  val mode = audio.ringerMode
  vibrate(context, kind.channelFor(context, mode))
  val earphones = if (mode == AudioManager.RINGER_MODE_VIBRATE) findEarphones(context) else null
  return when {
    mode == AudioManager.RINGER_MODE_SILENT -> "silentMode"
    mode == AudioManager.RINGER_MODE_VIBRATE && earphones == null -> "vibrateMode"
    audio.getStreamVolume(AudioManager.STREAM_MUSIC) == 0 -> "volumeZero"
    else -> {
      play(kind, earphones) { release() }
      "played"
    }
  }
}

private fun alarmIntent(context: Context) = Intent(context, RestAlertReceiver::class.java)

private fun alarmPendingIntent(context: Context, kind: RestAlertKind, intent: Intent, flag: Int): PendingIntent? =
  PendingIntent.getBroadcast(context, kind.notificationId, intent, flag or PendingIntent.FLAG_IMMUTABLE)

private fun openApp(context: Context): PendingIntent? =
  context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
    PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }
