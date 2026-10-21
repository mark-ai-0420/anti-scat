package expo.modules.antiscatengine

import java.net.URI
import org.json.JSONObject
import java.net.IDN
import java.net.URLDecoder
import java.util.Locale

data class RuleHit(val domain: String, val tier: Int, val category: String)

/** Immutable after construction; swap one snapshot so DNS and accessibility readers never race edits. */
class RuleMatcher(payload: JSONObject) {
  private class Node {
    val children = HashMap<String, Node>()
    var hit: RuleHit? = null
  }
  private val root = Node()
  private data class Keyword(val text: String, val tier: Int, val category: String)
  private val keywords = ArrayList<Keyword>()
  private val affiliateHeuristics = payload.optBoolean("affiliateHeuristics", true)
  val blockedPackages = HashSet<String>()

  init {
    val domains = payload.optJSONArray("domains")
    require((domains?.length() ?: 0) <= 50000) { "Too many domain rules" }
    for (i in 0 until (domains?.length() ?: 0)) {
      val rule = domains!!.getJSONObject(i)
      val domain = normalize(rule.getString("domain").removePrefix("*."))
      require(domain.isNotEmpty()) { "Invalid domain rule" }
      var node = root
      for (label in domain.split('.').asReversed()) node = node.children.getOrPut(label) { Node() }
      node.hit = RuleHit(domain, rule.optInt("tier", 1), rule.optString("category", "custom"))
    }
    val typedWords = payload.optJSONArray("keywordRules")
    val words = typedWords ?: payload.optJSONArray("keywords")
    require((words?.length() ?: 0) <= 1000) { "Too many keyword rules" }
    for (i in 0 until (words?.length() ?: 0)) {
      val rule = typedWords?.getJSONObject(i)
      val word = (rule?.getString("keyword") ?: words!!.getString(i)).trim().lowercase(Locale.ROOT)
      require(word.length in 1..128) { "Invalid keyword rule" }
      keywords.add(Keyword(word, rule?.optInt("tier", 3) ?: 3, rule?.optString("category", "ads") ?: "ads"))
    }
    val packages = payload.optJSONArray("blockedPackages")
    require((packages?.length() ?: 0) <= 1000)
    for (i in 0 until (packages?.length() ?: 0)) blockedPackages.add(packages!!.getString(i))
  }

  fun matchDomain(input: String): RuleHit? {
    val domain = normalize(input)
    if (domain.isEmpty()) return null
    var node = root
    for (label in domain.split('.').asReversed()) {
      node = node.children[label] ?: return null
      node.hit?.let { return it.copy(domain = domain) }
    }
    return null
  }

  fun matchUrl(input: String): RuleHit? {
    val pending = java.util.ArrayDeque<String>()
    val seen = HashSet<String>()
    pending.add(input)
    while (pending.isNotEmpty() && seen.size < 12) {
      val source = pending.removeFirst().trim()
      if (source.length > 8192 || !seen.add(source) || source.any { it.isWhitespace() || it.code < 32 || it.code == 127 }) continue
      val explicitScheme = Regex("^[a-zA-Z][a-zA-Z0-9+.-]*:").containsMatchIn(source)
      val uri = try { URI(if (explicitScheme) source else "https://$source") } catch (_: Exception) { continue }
      if (uri.scheme?.lowercase(Locale.ROOT) !in listOf("http", "https") || uri.rawUserInfo != null) continue
      val host = uri.host ?: continue
      matchDomain(host)?.let { return it }
      var decoded = source.lowercase(Locale.ROOT)
      repeat(3) { decoded = decode(decoded) }
      decoded = decoded.lowercase(Locale.ROOT)
      for (keyword in keywords) {
        if (decoded.contains(keyword.text)) return RuleHit(normalize(host), keyword.tier, keyword.category)
      }
      val query = uri.rawQuery?.split('&')?.map { entry ->
        val pair = entry.split('=', limit = 2)
        decode(pair[0]).lowercase(Locale.ROOT) to if (pair.size == 2) decode(pair[1]).lowercase(Locale.ROOT) else ""
      } ?: emptyList()
      if (affiliateHeuristics && Regex("/(register|signup)([/?#]|$)", RegexOption.IGNORE_CASE).containsMatchIn(uri.path ?: "") &&
        query.any { it.first in listOf("agent", "aff_id", "affiliate_id") }) return RuleHit(normalize(host), 3, "ads")
      for ((parameter, value) in query) {
        if (parameter !in REDIRECT_KEYS) continue
        var candidate = value
        for (depth in 0 until 3) {
          val parsed = try { URI(if (candidate.contains("://")) candidate else "https://$candidate") } catch (_: Exception) { null }
          if (parsed?.host != null && candidate.contains('.')) { pending.add(candidate); break }
          val next = decode(candidate)
          if (next == candidate) break
          candidate = next
        }
      }
    }
    return null
  }
  private fun decode(input: String): String = try {
    // URLDecoder treats '+' as a space; percent-decoding URL text must preserve literal plus signs.
    URLDecoder.decode(input.replace("+", "%2B"), "UTF-8")
  } catch (_: Exception) { input }

  companion object {
    private val REDIRECT_KEYS = setOf("url", "u", "q", "redirect", "redirect_url", "redirect_uri", "target", "destination", "dest", "next", "to", "link")
    fun normalize(input: String): String = try {
      val value = IDN.toASCII(input.trim().trimEnd('.'), IDN.USE_STD3_ASCII_RULES).lowercase(Locale.ROOT)
      if (value.length > 253 || !value.contains('.') || value.split('.').any { it.isEmpty() || it.length > 63 }) "" else value
    } catch (_: Exception) { "" }
  }
}
