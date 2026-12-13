package com.kinofin.app.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.contentOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.util.UUID
import java.util.concurrent.TimeUnit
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
    @SerialName("AccessToken") val accessToken: String? = null,
    @SerialName("User") val user: AuthUser? = null,
    @SerialName("SessionInfo") val sessionInfo: AuthSessionInfo? = null,
    @SerialName("ServerId") val serverId: String? = null,
)

@Serializable
private data class AuthUser(
    @SerialName("Id") val id: String? = null,
    @SerialName("Name") val name: String? = null,
)

@Serializable
private data class AuthSessionInfo(
    @SerialName("Id") val id: String? = null,
    @SerialName("UserId") val userId: String? = null,
    @SerialName("UserName") val userName: String? = null,
)

@Serializable
private data class ItemsResponse(
    @SerialName("Items") val items: List<JellyfinTrack> = emptyList(),
)

@Serializable
data class ServerPublicInfo(
    @SerialName("ServerName") val serverName: String = "Jellyfin",
    @SerialName("Version") val version: String? = null,
    @SerialName("Id") val id: String? = null,
)

class JellyfinApiClient {
    private val client: OkHttpClient = try {
        val trustAllCerts = arrayOf<TrustManager>(
            object : X509TrustManager {
                override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
                override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
                override fun getAcceptedIssuers(): Array<X509Certificate> = arrayOf()
            }
        )
        val sslContext = SSLContext.getInstance("TLS").apply {
            init(null, trustAllCerts, SecureRandom())
        }
        OkHttpClient.Builder()
            .sslSocketFactory(sslContext.socketFactory, trustAllCerts[0] as X509TrustManager)
            .hostnameVerifier { _, _ -> true }
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(18, TimeUnit.SECONDS)
            .followRedirects(true)
            .followSslRedirects(true)
            .build()
    } catch (_: Exception) {
        OkHttpClient()
    }

    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
    }

    // Стабильный идентификатор устройства для предотвращения конфликтов сессий
    private val deviceId = "jellik_" + UUID.randomUUID().toString().replace("-", "").take(16)

    /**
     * Формирует канонический заголовок авторизации Jellyfin согласно спецификации official SDK:
     * MediaBrowser Client="...", Device="...", DeviceId="...", Version="..."
     * Используется идентификатор официального Android TV клиента для 100% совместимости
     * со всеми политиками безопасности и плагинами Jellyfin сервера.
     */
    fun authHeader(token: String? = null): String {
        val parts = mutableListOf(
            """Client="Jellyfin for Android TV"""",
            """Device="Android TV"""",
            """DeviceId="$deviceId"""",
            """Version="0.16.11""""
        )
        if (!token.isNullOrBlank()) {
            parts.add("""Token="$token"""")
        }
        return "MediaBrowser " + parts.joinToString(", ")
    }

    fun cleanServerUrl(rawUrl: String): String {
        var url = rawUrl.trim().trimEnd('/')
        if (!url.startsWith("http://", ignoreCase = true) && !url.startsWith("https://", ignoreCase = true)) {
            url = "http://$url"
        }
        return url
    }

    /**
     * Автоматически разрешает рабочий адрес сервера (подобно AddressCandidateHelper в официальном клиенте):
     * Если порт не указан, проверяет стандартный порт Jellyfin :8096, предотвращая ошибочные запросы к порту 80 роутеров.
     */
    suspend fun resolveServerUrl(rawUrl: String): String = withContext(Dispatchers.IO) {
        val cleaned = cleanServerUrl(rawUrl)
        val hasPort = runCatching {
            val uri = java.net.URI(cleaned)
            uri.port != -1
        }.getOrDefault(false)

        if (hasPort) {
            return@withContext cleaned
        }

        // Если порт не был указан явно, формируем список кандидатов
        val candidates = listOf(
            "$cleaned:8096",
            cleaned.replace("http://", "https://") + ":8920",
            cleaned
        )

        for (candidate in candidates) {
            try {
                val req = Request.Builder()
                    .url("$candidate/System/Info/Public")
                    .header("Accept", "application/json")
                    .header("Authorization", authHeader())
                    .header("X-Emby-Authorization", authHeader())
                    .build()

                client.newCall(req).execute().use { res ->
                    if (res.isSuccessful) {
                        return@withContext candidate
                    }
                }
            } catch (_: Exception) {
                // Пробуем следующего кандидата
            }
        }

        // Если автоопределение не ответило, используем адрес с портом 8096 по умолчанию для Jellyfin
        "$cleaned:8096"
    }

    suspend fun getPublicInfo(serverUrl: String): ServerPublicInfo? = withContext(Dispatchers.IO) {
        try {
            val url = cleanServerUrl(serverUrl)
            val req = Request.Builder()
                .url("$url/System/Info/Public")
                .header("Accept", "application/json")
                .header("Authorization", authHeader())
                .header("X-Emby-Authorization", authHeader())
                .header("User-Agent", "Jellyfin for Android TV/0.16.11 (OkHttp)")
                .build()

            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@withContext null
                val body = res.body?.string().orEmpty()
                json.decodeFromString<ServerPublicInfo>(body)
            }
        } catch (_: Exception) {
            null
        }
    }

    suspend fun authenticate(
        serverUrl: String,
        username: String,
        password: String,
    ): JellyfinSession = withContext(Dispatchers.IO) {
        val targetUrl = resolveServerUrl(serverUrl)
        val cleanUsername = username.trim()

        if (cleanUsername.isBlank()) {
            error("Введите имя пользователя")
        }

        // Валидный JSON согласно официальной модели AuthenticateUserByName
        val payloadJson = buildJsonObject {
            put("Username", cleanUsername)
            put("Pw", password)
        }.toString()

        val mediaType = "application/json; charset=utf-8".toMediaType()
        val requestBody = payloadJson.toRequestBody(mediaType)

        val headerVal = authHeader()
        val req = Request.Builder()
            .url("$targetUrl/Users/AuthenticateByName")
            .post(requestBody)
            .header("Authorization", headerVal)
            .header("X-Emby-Authorization", headerVal)
            .header("Accept", "application/json, application/octet-stream;q=0.9, */*;q=0.8")
            .header("User-Agent", "Jellyfin for Android TV/0.16.11 via jellyfin-sdk-kotlin")
            .build()

        client.newCall(req).execute().use { res ->
            val errorBody = res.body?.string().orEmpty()
            if (!res.isSuccessful) {
                val serverMsg = runCatching {
                    val element = json.parseToJsonElement(errorBody).jsonObject
                    element["detail"]?.jsonPrimitive?.contentOrNull
                        ?: element["message"]?.jsonPrimitive?.contentOrNull
                        ?: element["title"]?.jsonPrimitive?.contentOrNull
                }.getOrNull() ?: errorBody.trim().take(150)

                val message = when (res.code) {
                    400, 401 -> {
                        if (serverMsg.contains("Invalid username or password", ignoreCase = true) ||
                            errorBody.contains("Invalid username or password", ignoreCase = true)) {
                            "Неверный логин или пароль"
                        } else if (serverMsg.isNotBlank()) {
                            "Ошибка входа (HTTP ${res.code}): $serverMsg"
                        } else {
                            "Неверный логин или пароль (HTTP ${res.code})"
                        }
                    }
                    404 -> "Сервер Jellyfin не найден по адресу $targetUrl (HTTP 404). Проверьте порт сервера."
                    else -> "Ошибка сервера (${res.code}): ${serverMsg.ifBlank { res.message }}"
                }
                error(message)
            }

            val parsed = runCatching {
                json.decodeFromString<AuthResponse>(errorBody)
            }.getOrElse {
                error("Не удалось разобрать ответ авторизации от сервера: ${errorBody.take(100)}")
            }

            val token = parsed.accessToken
            if (token.isNullOrBlank()) {
                error("Сервер не вернул токен доступа. Проверьте права пользователя.")
            }

            val uid = parsed.user?.id ?: parsed.sessionInfo?.userId.orEmpty()
            val uname = parsed.user?.name ?: parsed.sessionInfo?.userName ?: cleanUsername

            val publicInfo = getPublicInfo(targetUrl)
            val serverName = publicInfo?.serverName ?: "Jellyfin"

            JellyfinSession(
                serverUrl = targetUrl,
                serverName = serverName,
                userId = uid,
                username = uname,
                accessToken = token,
            )
        }
    }

    suspend fun fetchAllTracks(session: JellyfinSession): List<JellyfinTrack> =
        withContext(Dispatchers.IO) {
            val url = "${session.serverUrl}/Users/${session.userId}/Items" +
                "?Recursive=true&IncludeItemTypes=Audio&SortBy=Album,ParentIndexNumber,IndexNumber&Limit=300"

            val headerVal = authHeader(session.accessToken)
            val req = Request.Builder()
                .url(url)
                .get()
                .header("Authorization", headerVal)
                .header("X-Emby-Authorization", headerVal)
                .header("Accept", "application/json")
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
