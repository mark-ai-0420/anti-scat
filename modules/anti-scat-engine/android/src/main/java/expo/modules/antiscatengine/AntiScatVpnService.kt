package expo.modules.antiscatengine

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress

class AntiScatVpnService : VpnService() {
  private var tun: ParcelFileDescriptor? = null
  private var worker: Thread? = null
  @Volatile private var upstreamSocket: DatagramSocket? = null
  @Volatile private var stopping = false

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (worker != null) return START_NOT_STICKY
    stopping = false
    stopRequested = false
    startError = null
    try {
      EngineState.load(this)
      startForeground(742, notification())
      // Route only virtual DNS and explicit encrypted-resolver endpoints. General traffic stays on its original network.
      val builder = Builder().setSession("Anti-Scat DNS Shield").setMtu(1500)
        .addAddress("10.111.222.2", 32).addDnsServer(DNS4).addRoute(DNS4, 32)
        .addAddress("fd00:111:222::2", 128).addDnsServer(DNS6).addRoute(DNS6, 128)
        .setBlocking(true)
      DOH4.forEach { builder.addRoute(it, 32) }
      DOH6.forEach { builder.addRoute(it, 128) }
      tun = builder.establish() ?: error("VPN permission revoked or interface unavailable")
      running = true
      worker = Thread({ runTunnel() }, "AntiScatDns").also { it.start() }
    } catch (error: Exception) {
      startError = error.message ?: "VPN startup failed"
      running = false
      stopSelf()
    }
    return START_NOT_STICKY
  }

  private fun runTunnel() {
    try {
      val descriptor = tun ?: return
      val input = FileInputStream(descriptor.fileDescriptor)
      val output = FileOutputStream(descriptor.fileDescriptor)
      val buffer = ByteArray(8192)
      while (!stopping) {
        val count = input.read(buffer)
        if (count <= 0) continue
        val query = DnsPacket.parse(buffer, count) ?: continue
        val destination = if (query.ipv6) query.packet.copyOfRange(24, 40) else query.packet.copyOfRange(16, 20)
        val expected = InetAddress.getByName(if (query.ipv6) DNS6 else DNS4).address
        // All packets to listed DoH/DoT resolver addresses are deliberately discarded, including TCP/443.
        if (!destination.contentEquals(expected)) continue
        val hit = EngineState.matcher.matchDomain(query.domain)
        val answer = if (hit != null) {
          EngineState.block(hit, "dns")
          DnsPacket.refused(query)
        } else forward(query) ?: DnsPacket.refused(query, 2)
        output.write(DnsPacket.response(query, answer))
      }
    } catch (error: Exception) {
      if (!stopping) startError = error.message ?: "DNS tunnel failed"
    } finally {
      running = false
      stopSelf()
    }
  }

  private fun forward(query: DnsPacket.Query): ByteArray? {
    for (server in listOf("1.1.1.1", "8.8.8.8")) {
      if (stopping) return null
      try {
        DatagramSocket().use { socket ->
          upstreamSocket = socket
          check(protect(socket)) { "Could not protect upstream DNS socket" }
          socket.soTimeout = 1200
          socket.connect(InetAddress.getByName(server), 53)
          socket.send(DatagramPacket(query.dns, query.dns.size))
          val received = DatagramPacket(ByteArray(4096), 4096)
          socket.receive(received)
          val answer = received.data.copyOf(received.length)
          if (DnsPacket.validResponse(query, answer)) return answer
        }
      } catch (_: Exception) {
        // Try the second resolver; return DNS SERVFAIL if both fail.
      } finally { upstreamSocket = null }
    }
    return null
  }

  private fun notification(): Notification {
    val manager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel("shield", "DNS protection", NotificationManager.IMPORTANCE_LOW))
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val builder = (if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, "shield") else Notification.Builder(this)).setContentTitle("Anti-Scat DNS shield")
      .setContentText("Local DNS protection is active").setSmallIcon(android.R.drawable.ic_lock_lock).setOngoing(true)
    if (launch != null) builder.setContentIntent(PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    return builder.build()
  }
  override fun onRevoke() { stopSelf(); super.onRevoke() }
  override fun onDestroy() {
    stopping = true
    running = false
    upstreamSocket?.close()
    try { tun?.close() } catch (_: Exception) { }
    tun = null
    worker?.interrupt()
    worker = null
    stopForeground(STOP_FOREGROUND_REMOVE)
    super.onDestroy()
  }
  companion object {
    @Volatile var stopRequested = false
    fun prepareStart() { startError = null }
    const val DNS4 = "10.111.222.1"
    const val DNS6 = "fd00:111:222::1"
    // These finite endpoints reduce bypass; unknown/private DoH resolvers and hardcoded IPs remain possible.
    val DOH4 = listOf("1.1.1.1", "1.0.0.1", "8.8.8.8", "8.8.4.4", "9.9.9.9", "149.112.112.112", "94.140.14.14", "94.140.15.15")
    val DOH6 = listOf("2606:4700:4700::1111", "2606:4700:4700::1001", "2001:4860:4860::8888", "2001:4860:4860::8844")
    @Volatile var running = false
      private set
    @Volatile var startError: String? = null
      private set
  }
}
