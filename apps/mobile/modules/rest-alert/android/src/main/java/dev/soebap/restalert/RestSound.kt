package dev.soebap.restalert

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build

private val EARPHONES =
  setOf(
    AudioDeviceInfo.TYPE_WIRED_HEADSET,
    AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
    AudioDeviceInfo.TYPE_USB_HEADSET,
    AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
    AudioDeviceInfo.TYPE_BLE_HEADSET,
    AudioDeviceInfo.TYPE_HEARING_AID,
  )

/** 지금 소리가 나가는 이어폰. 스피커로도 나가는 중이면 없는 것으로 본다. 블루투스 스피커는 이어폰과 구별되지 않는다. */
fun findEarphones(context: Context): AudioDeviceInfo? {
  val audio = context.getSystemService(AudioManager::class.java)
  val earphones = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).filter { it.type in EARPHONES }
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return earphones.firstOrNull()
  val routed = audio.getAudioDevicesForAttributes(REST_AUDIO)
  if (routed.any { it.type !in EARPHONES }) return null
  return earphones.firstOrNull { device -> routed.any { it.type == device.type } }
}

/** 휴식 소리를 직접 한 번 재생한다. 알림 채널의 소리와 같은 파일, 같은 음량이다. 메인 스레드에서만 쓴다. */
class RestSound(private val context: Context) {
  private val audio = context.getSystemService(AudioManager::class.java)
  private val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(REST_AUDIO).build()
  private var player: MediaPlayer? = null

  /** [device] 가 있으면 그쪽으로만 낸다. */
  fun play(kind: RestAlertKind, device: AudioDeviceInfo?, onDone: () -> Unit) {
    player =
      MediaPlayer().apply {
        setAudioAttributes(REST_AUDIO)
        setDataSource(context, kind.soundUri(context))
        if (device != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) setPreferredDevice(device)
        setOnCompletionListener { onDone() }
        setOnErrorListener { _, _, _ -> onDone().let { true } }
        prepare()
      }
    audio.requestAudioFocus(focus)
    player?.start()
  }

  fun release() {
    player?.release()
    player = null
    audio.abandonAudioFocusRequest(focus)
  }
}
