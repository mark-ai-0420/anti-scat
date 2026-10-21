package expo.modules.antiscatengine

import org.junit.Assert.*
import org.junit.Test
import org.json.JSONObject

class DnsPacketTest {
  private val dns = byteArrayOf(0x12, 0x34, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 4, 0x65, 0x76, 0x69, 0x6c, 3, 0x63, 0x6f, 0x6d, 0, 0, 1, 0, 1)
  private fun packet(ipv6: Boolean = false): ByteArray {
    val header = if (ipv6) 40 else 20
    return ByteArray(header + 8 + dns.size).also {
      it[0] = if (ipv6) 0x60 else 0x45
      if (ipv6) { it[5] = (8 + dns.size).toByte(); it[6] = 17; it[23] = 2; it[39] = 1 }
      else { it[3] = it.size.toByte(); it[9] = 17; it[12] = 10; it[15] = 2; it[16] = 10; it[19] = 1 }
      it[header] = 0x7f; it[header + 1] = 0x01; it[header + 3] = 53
      it[header + 5] = (8 + dns.size).toByte()
      dns.copyInto(it, header + 8)
    }
  }
  @Test fun parsesBothFamiliesAndBuildsChecksummedNxDomain() {
    for (ipv6 in listOf(false, true)) {
      val packet = packet(ipv6)
      val query = DnsPacket.parse(packet, packet.size)!!
      assertEquals("evil.com", query.domain)
      val refusal = DnsPacket.refused(query)
      assertEquals(3, refusal[3].toInt() and 15)
      assertTrue(DnsPacket.validResponse(query, refusal))
      val response = DnsPacket.response(query, refusal)
      val header = if (ipv6) 40 else 20
      assertEquals(53, response[header + 1].toInt())
      assertEquals(0x7f, response[header + 2].toInt())
      assertTrue(response[header + 6].toInt() != 0 || response[header + 7].toInt() != 0)
      if (!ipv6) assertEquals(0xffff, wordSum(response.copyOfRange(0, 20)))
    }
  }
  @Test fun rejectsTruncatedFragmentedCompressedAndNonDnsPackets() {
    val original = packet()
    for (length in 0 until original.size) assertNull(DnsPacket.parse(original, length))
    assertNull(DnsPacket.parse(original.copyOf().also { it[6] = 0x20 }, original.size))
    assertNull(DnsPacket.parse(original.copyOf().also { it[23] = 80 }, original.size))
    assertNull(DnsPacket.parse(original.copyOf().also { it[40] = 0xc0.toByte() }, original.size))
    assertNull(DnsPacket.parse(original.copyOf().also { it[32] = 0xff.toByte() }, original.size))
  }
  @Test fun rejectsUnrelatedUpstreamResponse() {
    val original = packet()
    val query = DnsPacket.parse(original, original.size)!!
    assertFalse(DnsPacket.validResponse(query, dns))
    val answer = DnsPacket.refused(query)
    assertFalse(DnsPacket.validResponse(query, answer.copyOf().also { it[0] = 99 }))
    assertFalse(DnsPacket.validResponse(query, answer.copyOf().also { it[13] = 99 }))
  }
  @Test fun matchesSuffixesAndRedirectsWithoutMatchingDomainLookalikes() {
    val matcher = RuleMatcher(JSONObject("""{"domains":[{"domain":"evil.com","tier":1,"category":"operators"}],"keywords":["scatter-bonus","agent_id="],"blockedPackages":[]}"""))
    assertNotNull(matcher.matchDomain("CDN.EVIL.COM."))
    assertNull(matcher.matchDomain("notevil.com"))
    assertNull(matcher.matchDomain("evil.com.safe.org"))
    assertNotNull(matcher.matchUrl("https://safe.org/?url=https%3A%2F%2Fevil.com"))
    assertNotNull(matcher.matchUrl("https://mirror.net/scatter-bonus"))
    assertNotNull(matcher.matchUrl("https://safe.org/?agent_id=2"))
    assertNotNull(matcher.matchUrl("https://mirror.net/register?agent_id=2"))
    assertNotNull(matcher.matchUrl("https://mirror.net/register?affiliate_id=2"))
    assertNull(matcher.matchUrl("https://evil.com@safe.org"))
    assertNotNull(matcher.matchUrl("https://safe.org/?dest=https%253A%252F%252Fevil.com"))
    assertNull(matcher.matchUrl("file:///evil.com"))
    assertNull(matcher.matchUrl("https://safe.org/invalid url"))
  }
  private fun wordSum(bytes: ByteArray): Int {
    var sum = 0
    for (i in bytes.indices step 2) sum += ((bytes[i].toInt() and 255) shl 8) + (bytes[i + 1].toInt() and 255)
    while (sum ushr 16 != 0) sum = (sum and 65535) + (sum ushr 16)
    return sum
  }
}
