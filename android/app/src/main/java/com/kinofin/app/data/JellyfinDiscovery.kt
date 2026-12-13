package com.kinofin.app.data

import android.content.Context
import android.net.DhcpInfo
import android.net.wifi.WifiManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.contentOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException
import java.util.concurrent.TimeUnit

@Serializable
data class DiscoveredJellyfinServer(
    @SerialName("Id") val id: String = "",
    @SerialName("Name") val name: String = "Jellyfin Server",
    @SerialName("Address") val address: String = "",
    @SerialName("EndpointAddress") val endpointAddress: String? = null,
)

/**
 * Надежный автопоиск серверов Jellyfin в локальной сети:
 * 1. UDP Broadcast по стандартному протоколу Jellyfin (порт 7359).
 *    Поддерживает "who is JellyfinServer?" и очистку от нулевых байтов/пробелов.
 * 2. Рассылка по всем широковещательным адресам интерфейсов (wlan0, eth0) и расчетному /24 broadcast.
 * 3. Параллельное HTTP-зондирование шлюза Wi-Fi и локальных кандидатов на порту 8096,
 *    если роутер блокирует UDP-рассылки между клиентами (Client Isolation / Multicast filtering).
 */
class JellyfinDiscovery(private val context: Context) {
    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
    }

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(1200, TimeUnit.MILLISECONDS)
        .readTimeout(1200, TimeUnit.MILLISECONDS)
        .build()

    suspend fun discoverServers(timeoutMs: Int = 3000): List<DiscoveredJellyfinServer> =
        withContext(Dispatchers.IO) {
            val found = linkedMapOf<String, DiscoveredJellyfinServer>()

            // Запускаем параллельно UDP поиск и быстрое HTTP зондирование
            val udpJob = async { discoverViaUdp(timeoutMs) }
            val httpJob = async { probeSubnetHttp() }

            val udpResults = udpJob.await()
            val httpResults = httpJob.await()

            udpResults.forEach { srv ->
                val clean = srv.address.trimEnd('/')
                if (clean.isNotBlank()) found[clean] = srv.copy(address = clean)
            }

            httpResults.forEach { srv ->
                val clean = srv.address.trimEnd('/')
                if (clean.isNotBlank() && !found.containsKey(clean)) {
                    found[clean] = srv.copy(address = clean)
                }
            }

            found.values.toList()
        }

    private fun discoverViaUdp(timeoutMs: Int): List<DiscoveredJellyfinServer> {
        val found = mutableListOf<DiscoveredJellyfinServer>()
        val multicastLock = runCatching {
            val wifiManager = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            wifiManager?.createMulticastLock("jellik-discovery")?.apply {
                setReferenceCounted(false)
                acquire()
            }
        }.getOrNull()

        var socket: DatagramSocket? = null
        try {
            socket = DatagramSocket().apply {
                broadcast = true
                soTimeout = 500
            }

            val targetAddresses = mutableSetOf<InetAddress>()
            runCatching {
                targetAddresses.add(InetAddress.getByName("255.255.255.255"))
                targetAddresses.add(InetAddress.getByAddress(byteArrayOf(255.toByte(), 255.toByte(), 255.toByte(), 255.toByte())))
            }

            // Получаем широковещательные адреса всех активных интерфейсов Wi-Fi / Ethernet
            runCatching {
                val interfaces = NetworkInterface.getNetworkInterfaces()
                while (interfaces.hasMoreElements()) {
                    val intf = interfaces.nextElement()
                    if (!intf.isUp || intf.isLoopback) continue
                    for (intfAddr in intf.interfaceAddresses) {
                        val bcast = intfAddr.broadcast
                        if (bcast != null) {
                            targetAddresses.add(bcast)
                        }
                        // Расчет подсети /24 на основе локального IP
                        val hostAddr = intfAddr.address?.hostAddress
                        if (hostAddr != null && hostAddr.contains(".") && !hostAddr.startsWith("127.")) {
                            val parts = hostAddr.split(".")
                            if (parts.size == 4) {
                                val subnetBcast = "${parts[0]}.${parts[1]}.${parts[2]}.255"
                                runCatching { targetAddresses.add(InetAddress.getByName(subnetBcast)) }
                            }
                        }
                    }
                }
            }

            // Добавляем broadcast на основе шлюза Wi-Fi
            runCatching {
                val wifiManager = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
                val dhcp: DhcpInfo? = wifiManager?.dhcpInfo
                if (dhcp != null && dhcp.gateway != 0) {
                    val gwIp = intToIp(dhcp.gateway)
                    val parts = gwIp.split(".")
                    if (parts.size == 4) {
                        targetAddresses.add(InetAddress.getByName("${parts[0]}.${parts[1]}.${parts[2]}.255"))
                    }
                }
            }

            // Отправляем запросы обнаружения Jellyfin
            val messages = listOf("who is JellyfinServer?", "Who is JellyfinServer?")
            for (msg in messages) {
                val bytes = msg.toByteArray(Charsets.UTF_8)
                for (target in targetAddresses) {
                    runCatching {
                        val packet = DatagramPacket(bytes, bytes.size, target, 7359)
                        socket.send(packet)
                    }
                }
            }

            val deadline = System.currentTimeMillis() + timeoutMs
            val buffer = ByteArray(2048)

            while (System.currentTimeMillis() < deadline) {
                val packet = DatagramPacket(buffer, buffer.size)
                try {
                    socket.receive(packet)
                    val rawText = String(packet.data, 0, packet.length, Charsets.UTF_8)
                        .replace("\u0000", "")
                        .trim()

                    // Извлекаем JSON-объект между первой '{' и последней '}'
                    val startIdx = rawText.indexOf('{')
                    val endIdx = rawText.lastIndexOf('}')
                    if (startIdx != -1 && endIdx > startIdx) {
                        val jsonStr = rawText.substring(startIdx, endIdx + 1)
                        val obj = json.parseToJsonElement(jsonStr).jsonObject
                        val addr = obj["Address"]?.jsonPrimitive?.contentOrNull
                            ?: obj["address"]?.jsonPrimitive?.contentOrNull
                            ?: ""
                        val name = obj["Name"]?.jsonPrimitive?.contentOrNull
                            ?: obj["name"]?.jsonPrimitive?.contentOrNull
                            ?: "Jellyfin Server"
                        val id = obj["Id"]?.jsonPrimitive?.contentOrNull
                            ?: obj["id"]?.jsonPrimitive?.contentOrNull
                            ?: ""

                        val host = packet.address.hostAddress.orEmpty()
                        val finalAddress = if (addr.isBlank() || addr.contains("0.0.0.0")) {
                            "http://$host:8096"
                        } else {
                            addr
                        }.trimEnd('/')

                        found.add(DiscoveredJellyfinServer(
                            id = id,
                            name = name,
                            address = finalAddress,
                            endpointAddress = host
                        ))
                    }
                } catch (_: SocketTimeoutException) {
                    // Таймаут отдельного чтения — продолжаем цикл до дедлайна
                } catch (_: Exception) {
                    // Игнорируем нерелевантные сетевые пакеты
                }
            }
        } catch (_: Exception) {
            // Игнорируем сетевые ошибки создания сокета
        } finally {
            runCatching { socket?.close() }
            runCatching {
                if (multicastLock?.isHeld == true) multicastLock.release()
            }
        }

        return found
    }

    private suspend fun probeSubnetHttp(): List<DiscoveredJellyfinServer> = withContext(Dispatchers.IO) {
        val found = mutableListOf<DiscoveredJellyfinServer>()
        val candidates = mutableSetOf<String>()

        // Шлюз Wi-Fi роутера
        runCatching {
            val wifiManager = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            val dhcp: DhcpInfo? = wifiManager?.dhcpInfo
            if (dhcp != null && dhcp.gateway != 0) {
                val gwIp = intToIp(dhcp.gateway)
                candidates.add("http://$gwIp:8096")
                val parts = gwIp.split(".")
                if (parts.size == 4) {
                    val prefix = "${parts[0]}.${parts[1]}.${parts[2]}"
                    // Популярные IP адреса домашних серверов/NAS в подсети
                    listOf(2, 3, 5, 10, 20, 50, 100, 150, 200).forEach { lastOctet ->
                        candidates.add("http://$prefix.$lastOctet:8096")
                    }
                }
            }
        }

        val jobs = candidates.map { candidate ->
            async {
                runCatching {
                    val req = Request.Builder()
                        .url("$candidate/System/Info/Public")
                        .header("Accept", "application/json")
                        .build()

                    httpClient.newCall(req).execute().use { res ->
                        if (res.isSuccessful) {
                            val body = res.body?.string().orEmpty()
                            val info = json.decodeFromString<ServerPublicInfo>(body)
                            DiscoveredJellyfinServer(
                                id = info.id.orEmpty(),
                                name = info.serverName,
                                address = candidate,
                            )
                        } else null
                    }
                }.getOrNull()
            }
        }

        jobs.awaitAll().filterNotNull().forEach { found.add(it) }
        found
    }

    private fun intToIp(ipInt: Int): String {
        return "${ipInt and 0xFF}.${ipInt shr 8 and 0xFF}.${ipInt shr 16 and 0xFF}.${ipInt shr 24 and 0xFF}"
    }
}
