package expo.modules.antiscatengine

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AntiScatEngineModule : Module() {
  private val handler = Handler(Looper.getMainLooper())
  private var pendingStart: Promise? = null
  private fun context(): Context = appContext.reactContext ?: error("React context unavailable")
  private fun accessibilityEnabled(): Boolean {
    val context = context()
    val expected = ComponentName(context, AntiScatAccessibilityService::class.java)
    return Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
      ?.split(':')?.any { ComponentName.unflattenFromString(it) == expected } ?: false
  }
  private fun status(): Map<String, Any> = EngineState.commitmentStatus(context()) + mapOf(
    "available" to true, "vpnRunning" to AntiScatVpnService.running, "accessibilityEnabled" to accessibilityEnabled())

  override fun definition() = ModuleDefinition {
    Name("AntiScatEngine")
    Events("onBlockEvent")
    OnCreate {
      EngineState.load(context())
      EngineState.emit = { event -> sendEvent("onBlockEvent", event) }
    }
    OnDestroy {
      EngineState.emit = null
      pendingStart?.reject("E_CANCELLED", "Application closed during VPN setup", null)
      pendingStart = null
      handler.removeCallbacksAndMessages(null)
    }
    AsyncFunction("getStatus") { status() }
    AsyncFunction("drainBlockEvents") { EngineState.drainEvents(context()) }
    AsyncFunction("isVpnRunning") { AntiScatVpnService.running }
    AsyncFunction("isAccessibilityEnabled") { accessibilityEnabled() }
    AsyncFunction("openAccessibilitySettings") {
      context().startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    AsyncFunction("updateRules") { rules: Map<String, Any?> -> EngineState.updateRules(context(), rules) }
    AsyncFunction("setCommitmentLock") { options: Map<String, Any?>, unlockPin: String? -> EngineState.setCommitment(context(), options, unlockPin) }
    AsyncFunction("stopVpn") { promise: Promise ->
      handler.post {
        try { EngineState.requestStop(context()); awaitStopped(promise, 0) }
        catch (error: Exception) { promise.reject("E_LOCKED", error.message, null) }
      }
    }
    AsyncFunction("startVpn") { promise: Promise ->
      handler.post {
        if (pendingStart != null) {
          promise.reject("E_BUSY", "VPN permission request already pending", null)
        } else if (AntiScatVpnService.running) {
          promise.resolve(true)
        } else {
          pendingStart = promise
          try {
            val permission = VpnService.prepare(context())
            if (permission == null) launchVpn()
            else {
              val activity = appContext.currentActivity ?: error("Open the app to approve VPN permission")
              @Suppress("DEPRECATION")
              activity.startActivityForResult(permission, VPN_PERMISSION_REQUEST)
            }
          } catch (error: Exception) { failStart(error.message ?: "VPN permission failed") }
        }
      }
    }
    OnActivityResult { _, payload ->
      if (payload.requestCode == VPN_PERMISSION_REQUEST && pendingStart != null) {
        if (payload.resultCode == Activity.RESULT_OK) launchVpn()
        else { pendingStart?.resolve(false); pendingStart = null }
      }
    }
  }
  private fun launchVpn() {
    try {
      AntiScatVpnService.prepareStart()
      val intent = Intent(context(), AntiScatVpnService::class.java)
      if (Build.VERSION.SDK_INT >= 26) context().startForegroundService(intent) else context().startService(intent)
      awaitRunning(0)
    } catch (error: Exception) { failStart(error.message ?: "Could not start VPN") }
  }
  private fun awaitRunning(attempt: Int) {
    handler.postDelayed({
      if (pendingStart == null) return@postDelayed
      if (AntiScatVpnService.running) { pendingStart?.resolve(true); pendingStart = null }
      else if (AntiScatVpnService.startError != null || attempt >= 50) failStart(AntiScatVpnService.startError ?: "VPN startup timed out")
      else awaitRunning(attempt + 1)
    }, 100)
  }
  private fun awaitStopped(promise: Promise, attempt: Int) {
    handler.postDelayed({
      if (!AntiScatVpnService.running) promise.resolve(true)
      else if (attempt >= 50) promise.reject("E_STOP", "VPN stop timed out", null)
      else awaitStopped(promise, attempt + 1)
    }, 100)
  }
  private fun failStart(message: String) {
    pendingStart?.reject("E_VPN", message, null)
    pendingStart = null
  }
  companion object { private const val VPN_PERMISSION_REQUEST = 4742 }
}
