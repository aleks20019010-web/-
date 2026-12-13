package com.kinofin.app.data

import android.os.Build
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.util.UUID
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager

@Serializable
data class JellyfinSession(
    val serverUrl: String,
    val serverName: String,
    val userId: String,
    val username: String,
    val accessToken: String,
)

@Serializable
data class JellyfinTrack(
    @SerialName("Id") val id: String,
    @SerialName("Name") val title: String,
    @SerialName("Album") val album: String = "",
    @SerialName("AlbumId") val albumId: String = "",
    @SerialName("Artists") val artists: List<String> = emptyList(),
    @SerialName("RunTimeTicks") val runTimeTicks: Long = 0L,
    @SerialName("IndexNumber") val indexNumber: Int = 1,
) {
    val durationMs: Long get() = runTimeTicks / 10_000L
    val artistDisplay: String get() = artists.firstOrNull() ?: "Неизвестный исполнитель"
}

@Serializable
private data class AuthResponse(
    @SerialName("AccessToken") val accessToken: String,
    @SerialName("User") val user: AuthUser,
)

@Serializable
private data class AuthUser(
    @SerialName("Id") val id: String,
    @SerialName("Name") val name: String,
)

@Serializable
private data class ItemsResponse(
    @SerialName("Items") val items: List<JellyfinTrack> = emptyList(),
)

class JellyfinApiClient {
    // Создаем OkHttpClient с поддержкой самоподписанных HTTPS сертификатов и HTTP/1.1 / HTTP/2 проксирования
    private val client: OkHttpClient = try {
        val trustAllCerts = arrayOf<TrustManager>(
            object : X509TrustManager {
                override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
                override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
                override fun getAcceptedIssuers(): Array<X509Certificate> = arrayOf()
            }
        )
        val sslContext = SSLContext.getInstance("SSL").apply {
            init(null, trustAllCerts, SecureRandom())
        }
        OkHttpClient.Builder()
            .sslSocketFactory(sslContext.socketFactory, trustAllCerts[0] as X509TrustManager)
            .hostnameVerifier { _, _ -> true }
            .followRedirects(true)
            .followSslRedirects(true)
            .build()
    } catch (_: Exception) {
        OkHttpClient()
    }

    private val json = Json { ignoreUnknownKeys = true }
    private val deviceId = UUID.randomUUID().toString()

    private fun authHeader(token: String? = null): String {
        val base = """MediaBrowser Client="Джеллик", Device="Android/TV", DeviceId="$deviceId", Version="1.0.0""""
        return if (token != null) """$base, Token="$token"""" else base
    }

    suspend fun authenticate(
        serverUrl: String,
        username: String,
        password: String,
    ): JellyfinSession = withContext(Dispatchers.IO) {
        val cleanUrl = serverUrl.trim().trimEnd('/')
        val payload = """{"Username":"$username","Pw":"$password"}"""
            .toRequestBody("application/json".toMediaType())

        val req = Request.Builder()
            .url("$cleanUrl/Users/AuthenticateByName")
            .post(payload)
            .header("X-Emby-Authorization", authHeader())
            .header("Content-Type", "application/json")
            .build()

        client.newCall(req).execute().use { res ->
            if (!res.isSuccessful) {
                val errorBody = res.body?.string().orEmpty()
                error("Ошибка авторизации (${res.code}): $errorBody")
            }
            val body = res.body?.string().orEmpty()
            val parsed = json.decodeFromString<AuthResponse>(body)
            JellyfinSession(
                serverUrl = cleanUrl,
                serverName = "Jellyfin",
                userId = parsed.user.id,
                username = parsed.user.name,
                accessToken = parsed.accessToken,
            )
        }
    }

    suspend fun fetchAllTracks(session: JellyfinSession): List<JellyfinTrack> =
        withContext(Dispatchers.IO) {
            val url = "${session.serverUrl}/Users/${session.userId}/Items" +
                "?Recursive=true&IncludeItemTypes=Audio&SortBy=Album,ParentIndexNumber,IndexNumber&Limit=300"

            val req = Request.Builder()
                .url(url)
                .get()
                .header("X-Emby-Authorization", authHeader(session.accessToken))
                .build()

            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) error("Не удалось загрузить треки: HTTP ${res.code}")
                val body = res.body?.string().orEmpty()
                json.decodeFromString<ItemsResponse>(body).items
            }
        }

    fun buildAudioStreamUrl(
        session: JellyfinSession,
        trackId: String,
        maxBitrateBps: Int = 140_000_000,
    ): String {
        return "${session.serverUrl}/Audio/$trackId/universal" +
            "?UserId=${session.userId}" +
            "&DeviceId=$deviceId" +
            "&MaxStreamingBitrate=$maxBitrateBps" +
            "&Container=opus,webm|opus,mp3,aac,m4a|aac,flac,wav" +
            "&TranscodingContainer=mp3" +
            "&AudioCodec=mp3" +
            "&api_key=${session.accessToken}"
    }

    fun buildCoverUrl(session: JellyfinSession, itemId: String): String {
        return "${session.serverUrl}/Items/$itemId/Images/Primary?maxWidth=600&quality=90&api_key=${session.accessToken}"
    }
}
