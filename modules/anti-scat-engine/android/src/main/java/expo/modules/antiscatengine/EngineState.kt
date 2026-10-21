package expo.modules.antiscatengine

import android.content.Context
import android.content.Intent
import android.util.Base64
import org.json.JSONObject
import org.json.JSONArray
import java.util.UUID
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

object EngineState {
  @Volatile var matcher = RuleMatcher(JSONObject())
    private set
  @Volatile var emit: ((Map<String, Any>) -> Unit)? = null
  @Volatile private var applicationContext: Context? = null
  private fun prefs(context: Context) = context.getSharedPreferences("anti_scat_engine", Context.MODE_PRIVATE)
  @Synchronized fun load(context: Context) {
    applicationContext = context.applicationContext
    val json = prefs(context).getString("rules", "{}") ?: "{}"
    matcher = RuleMatcher(JSONObject(json))
  }
  @Synchronized fun updateRules(context: Context, payload: Map<String, Any?>) {
    val json = JSONObject(payload).toString()
    val preferences = prefs(context)
    check(!locked(context) || preferences.getString("rules", "{}") == json) { "Commitment is locked; rules cannot change" }
    val next = RuleMatcher(JSONObject(json))
    check(preferences.edit().putString("rules", json).commit()) { "Could not persist rules" }
    matcher = next
  }
  fun locked(context: Context): Boolean {
    val p = prefs(context)
    return when (p.getString("mode", "simple")) {
      "pin" -> true
      "cooldown" -> System.currentTimeMillis() < p.getLong("until", 0)
      else -> false
    }
  }
  fun commitmentStatus(context: Context): Map<String, Any> {
    val p = prefs(context)
    return mapOf("commitmentLocked" to locked(context), "commitmentMode" to (p.getString("mode", "simple") ?: "simple"),
      "commitmentUntil" to p.getLong("until", 0), "settingsGuard" to p.getBoolean("guard", false))
  }
  fun guard(context: Context) = locked(context) && prefs(context).getBoolean("guard", false)
  @Synchronized fun requestStop(context: Context) {
    check(!locked(context)) { "Commitment is locked" }
    AntiScatVpnService.stopRequested = true
    context.stopService(Intent(context, AntiScatVpnService::class.java))
  }
  @Synchronized fun setCommitment(context: Context, options: Map<String, Any?>, unlockPin: String?) {
    val p = prefs(context)
    if (locked(context)) {
      check(p.getString("mode", "simple") == "pin" && verifyPin(p.getString("hash", "")!!, p.getString("salt", "")!!, unlockPin)) { "Commitment is locked" }
    }
    val mode = options["mode"] as? String ?: "simple"
    require(mode in listOf("simple", "cooldown", "pin"))
    check(mode == "simple" || (AntiScatVpnService.running && !AntiScatVpnService.stopRequested)) { "Enable VPN before locking commitment" }
    val edit = p.edit().putString("mode", mode).putBoolean("guard", options["settingsGuard"] == true).remove("hash").remove("salt").remove("until")
    if (mode == "cooldown") {
      val until = (options["until"] as? Number)?.toLong() ?: 0
      require(until > System.currentTimeMillis() && until <= System.currentTimeMillis() + 7L * 86400000) { "Cooldown must be between now and seven days" }
      edit.putLong("until", until)
    }
    if (mode == "pin") {
      val pin = options["pin"] as? String ?: ""
      require(pin.matches(Regex("[0-9]{6,12}"))) { "Use a 6–12 digit accountability PIN" }
      val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
      edit.putString("salt", Base64.encodeToString(salt, Base64.NO_WRAP))
      edit.putString("hash", Base64.encodeToString(hashPin(pin, salt), Base64.NO_WRAP))
    }
    check(edit.commit()) { "Could not persist commitment" }
  }
  private fun hashPin(pin: String, salt: ByteArray): ByteArray {
    val spec = PBEKeySpec(pin.toCharArray(), salt, 210000, 256)
    return try { SecretKeyFactory.getInstance("PBKDF2WithHmacSHA1").generateSecret(spec).encoded } finally { spec.clearPassword() }
  }
  private fun verifyPin(hash: String, salt: String, pin: String?): Boolean {
    if (pin == null || !pin.matches(Regex("[0-9]{6,12}"))) return false
    return try { MessageDigest.isEqual(Base64.decode(hash, Base64.NO_WRAP), hashPin(pin, Base64.decode(salt, Base64.NO_WRAP))) } catch (_: Exception) { false }
  }
  @Synchronized fun drainEvents(context: Context): List<Map<String, Any>> {
    val p = prefs(context)
    val events = JSONArray(p.getString("events", "[]"))
    val result = (0 until events.length()).map { i ->
      val item = events.getJSONObject(i)
      mapOf<String, Any>("id" to item.getString("id"), "domain" to item.getString("domain"), "tier" to item.getInt("tier"),
        "category" to item.getString("category"), "layer" to item.getString("layer"), "timestamp" to item.getLong("timestamp"))
    }
    check(p.edit().remove("events").commit()) { "Could not acknowledge activity events" }
    return result
  }
  @Synchronized fun block(hit: RuleHit, layer: String) {
    val event = mapOf<String, Any>("id" to UUID.randomUUID().toString(), "domain" to hit.domain, "tier" to hit.tier,
      "category" to hit.category, "layer" to layer, "timestamp" to System.currentTimeMillis())
    applicationContext?.let { context ->
      val p = prefs(context)
      val previous = JSONArray(p.getString("events", "[]"))
      val next = JSONArray()
      for (i in maxOf(0, previous.length() - 199) until previous.length()) next.put(previous.getJSONObject(i))
      next.put(JSONObject(event))
      p.edit().putString("events", next.toString()).apply()
    }
    // A disappearing JS bridge must never stop DNS filtering.
    try { emit?.invoke(event) } catch (_: Exception) { }
  }
}
