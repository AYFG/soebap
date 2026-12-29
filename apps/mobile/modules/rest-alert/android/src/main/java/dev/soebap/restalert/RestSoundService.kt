package dev.soebap.restalert

import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log

/** 알림을 띄우고 이어폰으로 휴식 소리를 한 번 낸다. 뒤에 있는 앱은 이런 서비스 안에서만 음악을 줄이고 소리를 낼 수 있다. */
class RestSoundService : Service() {
  private val sound by lazy { RestSound(this) }
  private var alert: RestAlert? = null

  override fun onBind(intent: Intent?) = null

  override fun onStartCommand(intent: Intent, flags: Int, startId: Int): Int {
    val alert = RestAlert.from(intent)
    val notification = notification(alert)
    // 앞의 소리가 아직 나고 있으면 그 알림은 남기고 새 소리로 바꾼다.
    sound.release()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(alert.kind.notificationId, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
    } else {
      startForeground(alert.kind.notificationId, notification)
    }
    this.alert = alert
    running = this
    try {
      // 그사이 이어폰이 빠졌으면 스피커로 새지 않게 그만둔다.
      val earphones = findEarphones(this)
      if (earphones == null) finish(startId) else sound.play(alert.kind, earphones) { finish(startId) }
    } catch (e: Exception) {
      Log.w("RestAlert", "소리를 내지 못했습니다", e)
      finish(startId)
    }
    return START_NOT_STICKY
  }

  /** 소리만 끝내고 알림은 남긴다. */
  private fun finish(startId: Int) {
    sound.release()
    stopForeground(STOP_FOREGROUND_DETACH)
    // 떼어 낸 알림에는 지울 수 없다는 표시가 남으므로 보통 알림으로 다시 올린다. 진동은 다시 하지 않는다.
    alert?.let { getSystemService(NotificationManager::class.java).notify(it.kind.notificationId, notification(it)) }
    stopSelf(startId)
  }

  private fun notification(alert: RestAlert) = alert.notification(this, alert.kind.channelFor(this, AudioManager.RINGER_MODE_VIBRATE))

  override fun onDestroy() {
    running = null
    sound.release()
  }

  companion object {
    private var running: RestSoundService? = null

    /** 소리가 나는 중이면 알림과 함께 그친다. */
    fun stop(kind: RestAlertKind) {
      Handler(Looper.getMainLooper()).post {
        running?.takeIf { it.alert?.kind == kind }?.run {
          sound.release()
          stopForeground(STOP_FOREGROUND_REMOVE)
          stopSelf()
        }
      }
    }
  }
}
