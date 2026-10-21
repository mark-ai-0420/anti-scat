package expo.modules.antiscatengine

import android.accessibilityservice.AccessibilityService
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Toast
import java.util.ArrayDeque

class AntiScatAccessibilityService : AccessibilityService() {
  private var lastIntervention = 0L
  override fun onServiceConnected() {
    super.onServiceConnected()
    EngineState.load(this)
  }
  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    val packageId = event?.packageName?.toString() ?: return
    if (SystemClock.elapsedRealtime() - lastIntervention < 1500) return
    if (AntiScatVpnService.running && EngineState.matcher.blockedPackages.contains(packageId)) {
      intervene(RuleHit(packageId, 1, "operators")); return
    }
    val root = rootInActiveWindow ?: return
    try {
      if (packageId == "com.android.settings" || packageId in INSTALLERS) {
        if (EngineState.guard(this) && ownAppDangerScreen(root, packageId)) {
          intervene(RuleHit(packageName, 0, "commitment"))
        }
        return
      }
      if (!AntiScatVpnService.running || (packageId !in BROWSERS && packageId !in SOCIAL)) return
      val nodes = ArrayDeque<AccessibilityNodeInfo>()
      nodes.add(root)
      var inspected = 0
      while (nodes.isNotEmpty() && inspected++ < 180) {
        val node = nodes.removeFirst()
        try {
          val id = node.viewIdResourceName?.substringAfterLast('/') ?: ""
          val addressBar = id in URL_IDS
          val text = node.text?.toString()?.take(8192) ?: ""
          // In social WebViews inspect only explicit URLs, never arbitrary message/post text.
          val webLink = packageId in SOCIAL && text.startsWith("https://") && (node.isClickable || node.className?.contains("EditText") == true)
          if ((addressBar || webLink) && text.isNotBlank()) {
            val hit = EngineState.matcher.matchUrl(text)
            if (hit != null) { intervene(hit); break }
          }
          for (i in 0 until minOf(node.childCount, 40)) node.getChild(i)?.let { nodes.add(it) }
        } finally { if (node !== root) node.recycle() }
      }
      while (nodes.isNotEmpty()) nodes.removeFirst().let { if (it !== root) it.recycle() }
    } finally { root.recycle() }
  }
  private fun ownAppDangerScreen(root: AccessibilityNodeInfo, packageId: String): Boolean {
    val labels = ArrayList<String>()
    val queue = ArrayDeque<AccessibilityNodeInfo>()
    queue.add(root)
    var visited = 0
    while (queue.isNotEmpty() && visited++ < 100) {
      val node = queue.removeFirst()
      node.text?.toString()?.let { labels.add(it.lowercase()) }
      for (i in 0 until minOf(node.childCount, 30)) node.getChild(i)?.let { queue.add(it) }
      if (node !== root) node.recycle()
    }
    while (queue.isNotEmpty()) queue.removeFirst().let { if (it !== root) it.recycle() }
    val ownLabel = applicationInfo.loadLabel(packageManager).toString().lowercase()
    val identifiesOwnApp = labels.any { it == ownLabel || it == packageName }
    val dangerousAction = labels.any { it == "force stop" || it == "uninstall" || it == "disable" }
    // Never guard all Settings, app lists, VPN settings, or unrelated applications.
    return identifiesOwnApp && (dangerousAction || packageId in INSTALLERS)
  }
  private fun intervene(hit: RuleHit) {
    if (!performGlobalAction(GLOBAL_ACTION_BACK)) return
    lastIntervention = SystemClock.elapsedRealtime()
    if (hit.category != "commitment") EngineState.block(hit, "accessibility")
    Toast.makeText(this, if (hit.category == "commitment") "Commitment active. Unlock inside Anti-Scat." else "Anti-Scat blocked a gambling link", Toast.LENGTH_SHORT).show()
  }
  override fun onInterrupt() { }
  companion object {
    private val BROWSERS = setOf("com.android.chrome", "com.chrome.beta", "com.brave.browser", "com.microsoft.emmx", "com.opera.browser", "com.opera.mini.native", "com.sec.android.app.sbrowser", "org.mozilla.firefox", "org.mozilla.fenix")
    private val SOCIAL = setOf("com.facebook.katana", "com.facebook.orca", "com.zhiliaoapp.musically", "com.ss.android.ugc.trill", "org.telegram.messenger")
    private val INSTALLERS = setOf("com.google.android.packageinstaller", "com.android.packageinstaller", "com.google.android.permissioncontroller")
    private val URL_IDS = setOf("url_bar", "url_field", "url", "location_bar_edit_text", "mozac_browser_toolbar_url_view", "mozac_browser_toolbar_edit_url_view", "address_bar", "urlbar", "toolbar_url_view", "url_bar_text", "addressbarEdit")
  }
}
