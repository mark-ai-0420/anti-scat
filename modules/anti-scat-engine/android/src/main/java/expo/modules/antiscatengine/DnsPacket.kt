package expo.modules.antiscatengine

/** Bounded DNS-only IPv4/IPv6 codec. Fragmented IP and compressed query names are rejected. */
object DnsPacket {
  data class Query(val packet: ByteArray, val ipHeader: Int, val dns: ByteArray, val domain: String, val ipv6: Boolean)
  private fun u16(bytes: ByteArray, offset: Int) = ((bytes[offset].toInt() and 255) shl 8) or (bytes[offset + 1].toInt() and 255)
  private fun put16(bytes: ByteArray, offset: Int, value: Int) {
    bytes[offset] = (value shr 8).toByte(); bytes[offset + 1] = value.toByte()
  }
  fun parse(packet: ByteArray, length: Int): Query? {
    if (length < 28 || length > packet.size) return null
    val version = (packet[0].toInt() and 255) ushr 4
    val ipv6 = version == 6
    val header: Int
    val total: Int
    when (version) {
      4 -> {
        header = (packet[0].toInt() and 15) * 4
        if (header < 20 || header + 8 > length || packet[9].toInt() != 17) return null
        total = u16(packet, 2)
        if (u16(packet, 6) and 0x3fff != 0) return null
      }
      6 -> {
        if (length < 48 || packet[6].toInt() != 17) return null
        header = 40
        total = 40 + u16(packet, 4)
      }
      else -> return null
    }
    if (total > length || total < header + 20 || u16(packet, header + 2) != 53) return null
    val udpLength = u16(packet, header + 4)
    if (udpLength < 20 || header + udpLength != total) return null
    val dns = packet.copyOfRange(header + 8, total)
    if (u16(dns, 2) and 0xf800 != 0 || u16(dns, 4) != 1) return null
    var cursor = 12
    val labels = ArrayList<String>()
    var domainLength = 0
    while (cursor < dns.size) {
      val size = dns[cursor++].toInt() and 255
      if (size == 0) break
      if (size > 63 || cursor + size >= dns.size || domainLength + size > 253) return null
      val label = dns.copyOfRange(cursor, cursor + size)
      if (label.any { val n = it.toInt() and 255; n !in 33..126 }) return null
      labels.add(String(label, Charsets.US_ASCII)); domainLength += size + 1; cursor += size
    }
    if (labels.isEmpty() || cursor + 4 > dns.size || u16(dns, cursor + 2) != 1) return null
    // Only one standard question and no trailing answer/authority records in requests.
    if (u16(dns, 6) != 0 || u16(dns, 8) != 0) return null
    return Query(packet.copyOf(total), header, dns, labels.joinToString("."), ipv6)
  }
  fun refused(query: Query, code: Int = 3): ByteArray {
    val dns = query.dns.copyOf()
    dns[2] = (0x80 or (dns[2].toInt() and 1)).toByte()
    dns[3] = (0x80 or code).toByte()
    for (i in 6..11) dns[i] = 0
    // Drop EDNS additional records as ARCOUNT is cleared.
    var end = 12
    while ((dns[end].toInt() and 255) != 0) end += 1 + (dns[end].toInt() and 255)
    return dns.copyOf(end + 5)
  }
  fun validResponse(query: Query, dns: ByteArray): Boolean {
    if (dns.size < 12 || dns.size > 4096 || u16(dns, 0) != u16(query.dns, 0) || dns[2].toInt() and 0x80 == 0 || u16(dns, 4) != 1) return false
    var end = 12
    while (end < query.dns.size && query.dns[end].toInt() != 0) end += 1 + (query.dns[end].toInt() and 255)
    end += 5
    return end <= dns.size && query.dns.copyOfRange(12, end).contentEquals(dns.copyOfRange(12, end))
  }
  fun response(query: Query, dns: ByteArray): ByteArray {
    val header = if (query.ipv6) 40 else 20
    val output = ByteArray(header + 8 + dns.size)
    val sourceOffset = if (query.ipv6) 8 else 12
    val addressSize = if (query.ipv6) 16 else 4
    output[0] = if (query.ipv6) 0x60 else 0x45
    if (query.ipv6) {
      put16(output, 4, 8 + dns.size); output[6] = 17; output[7] = 64
    } else {
      put16(output, 2, output.size); output[8] = 64; output[9] = 17
    }
    query.packet.copyInto(output, sourceOffset, sourceOffset + addressSize, sourceOffset + 2 * addressSize)
    query.packet.copyInto(output, sourceOffset + addressSize, sourceOffset, sourceOffset + addressSize)
    put16(output, header, 53)
    put16(output, header + 2, u16(query.packet, query.ipHeader))
    put16(output, header + 4, 8 + dns.size)
    dns.copyInto(output, header + 8)
    if (!query.ipv6) put16(output, 10, checksum(output.copyOfRange(0, 20)))
    val pseudo = ByteArray(if (query.ipv6) 40 else 12)
    output.copyInto(pseudo, 0, sourceOffset, sourceOffset + addressSize * 2)
    if (query.ipv6) { put16(pseudo, 34, 8 + dns.size); pseudo[39] = 17 }
    else { pseudo[9] = 17; put16(pseudo, 10, 8 + dns.size) }
    val udpChecksum = checksum(pseudo + output.copyOfRange(header, output.size))
    put16(output, header + 6, if (udpChecksum == 0) 65535 else udpChecksum)
    return output
  }
  private fun checksum(bytes: ByteArray): Int {
    var sum = 0L
    var i = 0
    while (i < bytes.size) {
      sum += ((bytes[i].toInt() and 255) shl 8) + if (i + 1 < bytes.size) bytes[i + 1].toInt() and 255 else 0
      i += 2
    }
    while (sum ushr 16 != 0L) sum = (sum and 65535) + (sum ushr 16)
    return sum.toInt().inv() and 65535
  }
}
