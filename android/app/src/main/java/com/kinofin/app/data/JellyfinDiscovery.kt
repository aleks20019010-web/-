package com.kinofin.app.data

import android.content.Context
import android.net.wifi.WifiManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress

@Serializable
data class DiscoveredJellyfinServer(
    @SerialName("Id") val id: String = "",
    @SerialName("Name") val name: String = "Jellyfin Server",
    @SerialName("Address") val address: String = "",
    @SerialName("EndpointAddress") val endpointAddress: String? = null,
)

/**
 * Нативный автопоиск серверов Jellyfin в локальной Wi-Fi / LAN сети
 * по стандартному UDP-протоколу обнаружения Jellyfin (порт 7359).
 */
class JellyfinDiscovery(private val context: Context) {
    private val json = Json { ignoreUnknownKeys = true }

    suspend fun discoverServers(timeoutMs: Int = 2000): List<DiscoveredJellyfinServer> =
        withContext(Dispatchers.IO) {
            val found = linkedMapOf<String, DiscoveredJellyfinServer>()
            val wifiManager = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            val multicastLock = wifiManager?.createMulticastLock("kinofin-jellyfin-discovery")?.apply {
                setReferenceCounted(false)
                acquire()
            }

            var socket: DatagramSocket? = null
            try {
                socket = DatagramSocket(null).apply {
                    reuseAddress = true
                    broadcast = true
                    soTimeout = 400
                    bind(InetSocketAddress(0))
                }

                val probeBytes = "who is JellyfinServer?".toByteArray(Charsets.UTF_8)
                val broadcastAddr = InetAddress.getByName("255.255.255.255")
                socket.send(DatagramPacket(probeBytes, probeBytes.size, broadcastAddr, 7359))

                val deadline = System.currentTimeMillis() + timeoutMs
                val recvBuf = ByteArray(4096)

                while (System.currentTimeMillis() < deadline) {
                    val packet = DatagramPacket(recvBuf, recvBuf.size)
                    runCatching {
                        socket.receive(packet)
                        val payload = String(packet.data, 0, packet.length, Charsets.UTF_8)
                        val parsed = json.decodeFromString<DiscoveredJellyfinServer>(payload)
                        val cleanAddr = parsed.address.ifBlank {
                            "http://${packet.address.hostAddress}:8096"
                        }.trimEnd('/')
                        found[cleanAddr] = parsed.copy(address = cleanAddr)
                    }
                }
            } catch (_: Exception) {
                // Игнорируем таймаут сокета по завершении сканирования
            } finally {
                runCatching { socket?.close() }
                runCatching {
                    if (multicastLock?.isHeld == true) multicastLock.release()
                }
            }

            found.values.toList()
        }
}
