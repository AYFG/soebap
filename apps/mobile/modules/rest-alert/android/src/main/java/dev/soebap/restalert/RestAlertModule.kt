package dev.soebap.restalert

import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class RestAlertModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext).applicationContext

  private val sound by lazy { RestSound(context) }

  override fun definition() = ModuleDefinition {
    Name("RestAlert")

    Function("setup") { createRestChannels(context) }

    Function("schedule") { kind: String, at: Double, title: String, body: String, timeoutAfter: Double ->
      RestAlert(RestAlertKind.of(kind), title, body, timeoutAfter.toLong()).schedule(context, at.toLong())
    }

    AsyncFunction("preview") { kind: String -> sound.preview(context, RestAlertKind.of(kind)) }.runOnQueue(Queues.MAIN)

    Function("cancel") { kinds: List<String> -> kinds.forEach { RestAlertKind.of(it).cancel(context) } }
  }
}
