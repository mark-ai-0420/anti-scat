package expo.modules.antiscatengine

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class RuleMatcherTest {
  private fun matcher(affiliateHeuristics: Boolean = true) = RuleMatcher(JSONObject("""
    {"domains":[{"domain":"bingoplus.com","tier":1,"category":"operators"}],
     "keywords":["scatter-bonus","agent_id="],"affiliateHeuristics":$affiliateHeuristics}
  """))

  @Test fun blocksUppercaseAndMixedCaseEncodedKeywords() {
    val matcher = matcher()
    for (url in listOf(
      "https://mirror.example/%53%43%41%54%54%45%52%2D%42%4F%4E%55%53",
      "https://mirror.example/%53c%41t%54er-bonus",
      "https://mirror.example/%2553%2543%2541%2554%2554%2545%2552%252D%2542%254F%254E%2555%2553",
      "https://mirror.example/%252553%252543%252541%252554%252554%252545%252552%25252D%252542%25254F%25254E%252555%252553",
      "https://mirror.example/?%41%47%45%4E%54%5F%49%44=2",
      "https://safe.test/?%55%52%4C=https%3A%2F%2Fmirror.example%2F%2553%2543%2541%2554%2554%2545%2552%252D%2542%254F%254E%2555%2553"
    )) {
      val hit = matcher.matchUrl(url)
      assertEquals(url, "ads", hit?.category)
      assertEquals(url, 3, hit?.tier)
    }
  }

  @Test fun normalizesAffiliateQueryKeysAndHonorsHeuristicSwitch() {
    for (key in listOf("AGENT", "Aff_Id", "%41%46%46%49%4C%49%41%54%45%5F%49%44")) {
      val url = "https://mirror.example/register?$key=2"
      assertEquals(key, RuleHit("mirror.example", 3, "ads"), matcher().matchUrl(url))
      assertNull(key, matcher().matchUrl("https://mirror.example/?$key=2"))
      assertNull(key, matcher(false).matchUrl(url))
    }
  }

  @Test fun followsEncodedUppercaseRedirectKeysAndNestedDestinations() {
    assertEquals(RuleHit("bingoplus.com", 1, "operators"),
      matcher().matchUrl("https://safe.test/?%55%52%4C=https%253A%252F%252FBINGOPLUS.COM"))
  }
}
