package com.kinofin.app.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URLEncoder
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
data class JellyfinUserItemData(
    @SerialName("PlaybackPositionTicks") val playbackPositionTicks: Long = 0L,
    @SerialName("Played") val played: Boolean = false,
    @SerialName("IsFavorite") val isFavorite: Boolean = false,
    @SerialName("UnplayedItemCount") val unplayedItemCount: Int? = null,
    @SerialName("PlayedPercentage") val playedPercentage: Double? = null,
) {
    val positionMs: Long get() = playbackPositionTicks / 10_000L
}

@Serializable
data class MediaStreamInfo(
    @SerialName("Index") val index: Int = 0,
    @SerialName("Type") val type: String = "",
    @SerialName("Codec") val codec: String? = null,
    @SerialName("Language") val language: String? = null,
    @SerialName("DisplayTitle") val displayTitle: String? = null,
    @SerialName("Title") val title: String? = null,
    @SerialName("IsDefault") val isDefault: Boolean = false,
)

@Serializable
data class MediaSourceInfo(
    @SerialName("Id") val id: String = "",
    @SerialName("Container") val container: String? = null,
    @SerialName("Path") val path: String? = null,
    @SerialName("SupportsDirectPlay") val supportsDirectPlay: Boolean = true,
    @SerialName("SupportsDirectStream") val supportsDirectStream: Boolean = true,
    @SerialName("SupportsTranscoding") val supportsTranscoding: Boolean = true,
    @SerialName("TranscodingUrl") val transcodingUrl: String? = null,
    @SerialName("TranscodingContainer") val transcodingContainer: String? = null,
    @SerialName("RunTimeTicks") val runTimeTicks: Long? = null,
    @SerialName("ETag") val eTag: String? = null,
    @SerialName("MediaStreams") val mediaStreams: List<MediaStreamInfo> = emptyList(),
)

@Serializable
data class JellyfinMediaItem(
    @SerialName("Id") val id: String,
    @SerialName("Name") val name: String = "",
    @SerialName("OriginalTitle") val originalTitle: String? = null,
    @SerialName("Type") val type: String = "",
    @SerialName("MediaType") val mediaType: String? = null,
    @SerialName("CollectionType") val collectionType: String? = null,
    @SerialName("Overview") val overview: String? = null,
    @SerialName("ProductionYear") val productionYear: Int? = null,
    @SerialName("CommunityRating") val communityRating: Float? = null,
    @SerialName("OfficialRating") val officialRating: String? = null,
    @SerialName("Genres") val genres: List<String> = emptyList(),
    @SerialName("RunTimeTicks") val runTimeTicks: Long? = null,
    @SerialName("IndexNumber") val indexNumber: Int? = null,
    @SerialName("ParentIndexNumber") val parentIndexNumber: Int? = null,
    @SerialName("SeriesId") val seriesId: String? = null,
    @SerialName("SeriesName") val seriesName: String? = null,
    @SerialName("SeasonId") val seasonId: String? = null,
    @SerialName("SeasonName") val seasonName: String? = null,
    @SerialName("Album") val album: String? = null,
    @SerialName("AlbumId") val albumId: String? = null,
    @SerialName("Artists") val artists: List<String> = emptyList(),
    @SerialName("ImageTags") val imageTags: Map<String, String> = emptyMap(),
    @SerialName("BackdropImageTags") val backdropImageTags: List<String> = emptyList(),
    @SerialName("ParentBackdropItemId") val parentBackdropItemId: String? = null,
    @SerialName("SeriesPrimaryImageTag") val seriesPrimaryImageTag: String? = null,
    @SerialName("UserData") val userData: JellyfinUserItemData? = null,
    @SerialName("MediaSources") val mediaSources: List<MediaSourceInfo> = emptyList(),
) {
    val durationMs: Long get() = (runTimeTicks ?: 0L) / 10_000L
    val resumePositionMs: Long get() = userData?.positionMs ?: 0L
    val progressFraction: Float
        get() {
            val pct = userData?.playedPercentage
            if (pct != null && pct > 0.0) return (pct / 100.0).toFloat().coerceIn(0f, 1f)
            val total = durationMs
            val pos = resumePositionMs
            return if (total > 0L && pos > 0L) (pos.toFloat() / total.toFloat()).coerceIn(0f, 1f) else 0f
        }
    val subtitleText: String
        get() = when (type) {
            "Episode" -> {
                val s = parentIndexNumber?.let { "S%02d".format(it) }.orEmpty()
                val e = indexNumber?.let { "E%02d".format(it) }.orEmpty()
                val code = if (s.isNotEmpty() || e.isNotEmpty()) "$s$e · " else ""
                val show = seriesName?.takeIf { it.isNotBlank() }?.let { "$it · " }.orEmpty()
                "$show$code$name".trim()
            }
            "Audio" -> artists.firstOrNull() ?: album ?: "Аудио"
            else -> listOfNotNull(
                productionYear?.toString(),
                genres.take(2).takeIf { it.isNotEmpty() }?.joinToString(", "),
            ).joinToString(" · ")
        }
}

@Serializable
data class PlaybackInfoResponse(
    @SerialName("MediaSources") val mediaSources: List<MediaSourceInfo> = emptyList(),
    @SerialName("PlaySessionId") val playSessionId: String? = null,
)

data class ResolvedVideoPlayback(
    val streamUrl: String,
    val mediaSourceId: String,
    val playSessionId: String,
    val isDirectPlay: Boolean,
    val audioStreams: List<MediaStreamInfo>,
    val subtitleStreams: List<MediaStreamInfo>,
)

data class JellyfinHomeSection(
    val library: JellyfinMediaItem,
    val items: List<JellyfinMediaItem>,
)

data class JellyfinHomeData(
    val views: List<JellyfinMediaItem> = emptyList(),
    val resumeItems: List<JellyfinMediaItem> = emptyList(),
    val nextUpItems: List<JellyfinMediaItem> = emptyList(),
    val latestSections: List<JellyfinHomeSection> = emptyList(),
)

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
private data class MediaItemsResponse(
    @SerialName("Items") val items: List<JellyfinMediaItem> = emptyList(),
)

@Serializable
data class ServerPublicInfo(
    @SerialName("ServerName") val serverName: String = "Jellyfin",
    @SerialName("Version") val version: String? = null,
    @SerialName("Id") val id: String? = null,
)

class JellyfinApiClient {
    val okHttpClient: OkHttpClient = try {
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
            .readTimeout(20, TimeUnit.SECONDS)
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

    suspend fun resolveServerUrl(rawUrl: String): String = withContext(Dispatchers.IO) {
        val cleaned = cleanServerUrl(rawUrl)
        val hasPort = runCatching {
            val uri = java.net.URI(cleaned)
            uri.port != -1
        }.getOrDefault(false)

        if (hasPort) {
            return@withContext cleaned
        }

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

                okHttpClient.newCall(req).execute().use { res ->
                    if (res.isSuccessful) {
                        return@withContext candidate
                    }
                }
            } catch (_: Exception) {
                // Пробуем следующего кандидата
            }
        }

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

            okHttpClient.newCall(req).execute().use { res ->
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

        okHttpClient.newCall(req).execute().use { res ->
            val responseBody = res.body?.string().orEmpty()
            if (!res.isSuccessful) {
                val serverMsg = runCatching {
                    val element = json.parseToJsonElement(responseBody).jsonObject
                    element["detail"]?.jsonPrimitive?.contentOrNull
                        ?: element["message"]?.jsonPrimitive?.contentOrNull
                        ?: element["title"]?.jsonPrimitive?.contentOrNull
                }.getOrNull() ?: responseBody.trim().take(150)

                val message = when (res.code) {
                    400, 401 -> {
                        if (serverMsg.contains("Invalid username or password", ignoreCase = true) ||
                            responseBody.contains("Invalid username or password", ignoreCase = true)
                        ) {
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
                json.decodeFromString<AuthResponse>(responseBody)
            }.getOrElse {
                error("Не удалось разобрать ответ авторизации от сервера: ${responseBody.take(100)}")
            }

            val token = parsed.accessToken
            if (token.isNullOrBlank()) {
                error("Сервер не вернул токен доступа. Проверьте права пользователя.")
            }

            var uid = parsed.user?.id ?: parsed.sessionInfo?.userId.orEmpty()
            var uname = parsed.user?.name ?: parsed.sessionInfo?.userName ?: cleanUsername

            // Если сервер не прислал ID пользователя в AuthResponse, получаем его из /Users/Me
            if (uid.isBlank()) {
                runCatching {
                    val meBody = executeGet(targetUrl, "/Users/Me", token)
                    val meUser = json.decodeFromString<AuthUser>(meBody)
                    if (!meUser.id.isNullOrBlank()) uid = meUser.id
                    if (!meUser.name.isNullOrBlank()) uname = meUser.name
                }
            }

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

    private fun executeGet(serverUrl: String, pathAndQuery: String, token: String): String {
        val headerVal = authHeader(token)
        val req = Request.Builder()
            .url("${serverUrl.trimEnd('/')}$pathAndQuery")
            .get()
            .header("Authorization", headerVal)
            .header("X-Emby-Authorization", headerVal)
            .header("Accept", "application/json, application/octet-stream;q=0.9, */*;q=0.8")
            .build()

        okHttpClient.newCall(req).execute().use { res ->
            val body = res.body?.string().orEmpty()
            if (!res.isSuccessful) {
                error("HTTP ${res.code}: ${body.take(150).ifBlank { res.message }}")
            }
            return body
        }
    }

    private fun executePost(serverUrl: String, pathAndQuery: String, token: String, jsonBody: String = ""): String {
        val headerVal = authHeader(token)
        val body = jsonBody.toRequestBody("application/json; charset=utf-8".toMediaType())
        val req = Request.Builder()
            .url("${serverUrl.trimEnd('/')}$pathAndQuery")
            .post(body)
            .header("Authorization", headerVal)
            .header("X-Emby-Authorization", headerVal)
            .header("Accept", "application/json")
            .build()

        okHttpClient.newCall(req).execute().use { res ->
            val respBody = res.body?.string().orEmpty()
            if (!res.isSuccessful) {
                error("HTTP ${res.code}: ${respBody.take(150).ifBlank { res.message }}")
            }
            return respBody
        }
    }

    private fun executeDelete(serverUrl: String, pathAndQuery: String, token: String): String {
        val headerVal = authHeader(token)
        val req = Request.Builder()
            .url("${serverUrl.trimEnd('/')}$pathAndQuery")
            .delete()
            .header("Authorization", headerVal)
            .header("X-Emby-Authorization", headerVal)
            .header("Accept", "application/json")
            .build()

        okHttpClient.newCall(req).execute().use { res ->
            val respBody = res.body?.string().orEmpty()
            if (!res.isSuccessful) {
                error("HTTP ${res.code}: ${respBody.take(150).ifBlank { res.message }}")
            }
            return respBody
        }
    }

    /**
     * Загружает пользовательские медиатеки (UserViewsRepository: /Users/{userId}/Views)
     */
    suspend fun fetchUserViews(session: JellyfinSession): List<JellyfinMediaItem> = withContext(Dispatchers.IO) {
        val body = executeGet(session.serverUrl, "/Users/${session.userId}/Views", session.accessToken)
        json.decodeFromString<MediaItemsResponse>(body).items
            .filter { it.collectionType !in setOf("books", "folders") }
    }

    /**
     * Продолжить просмотр (/Users/{userId}/Items/Resume)
     */
    suspend fun fetchResumeItems(session: JellyfinSession, limit: Int = 24): List<JellyfinMediaItem> =
        withContext(Dispatchers.IO) {
            val path = "/Users/${session.userId}/Items/Resume" +
                "?Recursive=true&MediaTypes=Video&ExcludeItemTypes=AudioBook&Limit=$limit" +
                "&ImageTypeLimit=1&EnableTotalRecordCount=false&Fields=Overview,PrimaryImageAspectRatio,Genres"
            val body = executeGet(session.serverUrl, path, session.accessToken)
            json.decodeFromString<MediaItemsResponse>(body).items
        }

    /**
     * Следующие серии (/Shows/NextUp)
     */
    suspend fun fetchNextUp(session: JellyfinSession, limit: Int = 24): List<JellyfinMediaItem> =
        withContext(Dispatchers.IO) {
            val path = "/Shows/NextUp" +
                "?UserId=${session.userId}&Limit=$limit&ImageTypeLimit=1&EnableResumable=false" +
                "&Fields=Overview,PrimaryImageAspectRatio,Genres"
            val body = executeGet(session.serverUrl, path, session.accessToken)
            json.decodeFromString<MediaItemsResponse>(body).items
        }

    /**
     * Новое в библиотеке (/Users/{userId}/Items/Latest — возвращает JSON-массив напрямую!)
     */
    suspend fun fetchLatestMedia(
        session: JellyfinSession,
        parentId: String,
        limit: Int = 20,
    ): List<JellyfinMediaItem> = withContext(Dispatchers.IO) {
        val path = "/Users/${session.userId}/Items/Latest" +
            "?ParentId=$parentId&Limit=$limit&ImageTypeLimit=1&GroupItems=true" +
            "&Fields=Overview,PrimaryImageAspectRatio,Genres"
        val body = executeGet(session.serverUrl, path, session.accessToken)
        json.decodeFromString<List<JellyfinMediaItem>>(body)
    }

    /**
     * Загружает весь главный экран по схеме HomeRowsFragment официального клиента:
     * Медиатеки + Продолжить просмотр + Далее (сериалы) + Новое по каждой библиотеке.
     */
    suspend fun fetchHomeData(session: JellyfinSession): JellyfinHomeData = coroutineScope {
        val viewsDeferred = async { runCatching { fetchUserViews(session) }.getOrElse { emptyList() } }
        val resumeDeferred = async { runCatching { fetchResumeItems(session) }.getOrElse { emptyList() } }
        val nextUpDeferred = async { runCatching { fetchNextUp(session) }.getOrElse { emptyList() } }

        val views = viewsDeferred.await()
        val latestExcluded = setOf("playlists", "livetv", "boxsets", "books")
        val latestJobs = views
            .filterNot { it.collectionType in latestExcluded }
            .map { lib ->
                async {
                    val items = runCatching { fetchLatestMedia(session, lib.id, limit = 20) }
                        .getOrElse { emptyList() }
                    JellyfinHomeSection(library = lib, items = items)
                }
            }

        JellyfinHomeData(
            views = views,
            resumeItems = resumeDeferred.await(),
            nextUpItems = nextUpDeferred.await(),
            latestSections = latestJobs.awaitAll().filter { it.items.isNotEmpty() },
        )
    }

    /**
     * Каталог фильмов, сериалов, альбомов или результатов поиска (/Users/{userId}/Items)
     */
    suspend fun fetchLibraryItems(
        session: JellyfinSession,
        includeItemTypes: String? = null,
        parentId: String? = null,
        searchTerm: String? = null,
        sortBy: String = "SortName",
        sortOrder: String = "Ascending",
        filters: String? = null,
        limit: Int = 120,
    ): List<JellyfinMediaItem> = withContext(Dispatchers.IO) {
        val params = mutableListOf(
            "Recursive=true",
            "ImageTypeLimit=1",
            "Fields=Overview,PrimaryImageAspectRatio,Genres",
            "SortBy=$sortBy",
            "SortOrder=$sortOrder",
            "Limit=$limit",
        )
        if (!includeItemTypes.isNullOrBlank()) params.add("IncludeItemTypes=$includeItemTypes")
        if (!parentId.isNullOrBlank()) params.add("ParentId=$parentId")
        if (!filters.isNullOrBlank()) params.add("Filters=$filters")
        if (!searchTerm.isNullOrBlank()) {
            params.add("SearchTerm=${URLEncoder.encode(searchTerm.trim(), "UTF-8")}")
        }

        val path = "/Users/${session.userId}/Items?${params.joinToString("&")}"
        val body = executeGet(session.serverUrl, path, session.accessToken)
        json.decodeFromString<MediaItemsResponse>(body).items
    }

    suspend fun fetchItemDetails(session: JellyfinSession, itemId: String): JellyfinMediaItem =
        withContext(Dispatchers.IO) {
            val body = executeGet(session.serverUrl, "/Users/${session.userId}/Items/$itemId", session.accessToken)
            json.decodeFromString<JellyfinMediaItem>(body)
        }

    suspend fun fetchSeasons(session: JellyfinSession, seriesId: String): List<JellyfinMediaItem> =
        withContext(Dispatchers.IO) {
            val path = "/Shows/$seriesId/Seasons?UserId=${session.userId}&Fields=Overview,PrimaryImageAspectRatio"
            val body = executeGet(session.serverUrl, path, session.accessToken)
            json.decodeFromString<MediaItemsResponse>(body).items
        }

    suspend fun fetchEpisodes(
        session: JellyfinSession,
        seriesId: String,
        seasonId: String? = null,
    ): List<JellyfinMediaItem> = withContext(Dispatchers.IO) {
        val seasonParam = if (!seasonId.isNullOrBlank()) "&SeasonId=$seasonId" else ""
        val path = "/Shows/$seriesId/Episodes?UserId=${session.userId}$seasonParam&Fields=Overview,PrimaryImageAspectRatio,MediaSources"
        val body = executeGet(session.serverUrl, path, session.accessToken)
        json.decodeFromString<MediaItemsResponse>(body).items
    }

    suspend fun fetchSimilarItems(session: JellyfinSession, itemId: String): List<JellyfinMediaItem> =
        withContext(Dispatchers.IO) {
            val path = "/Items/$itemId/Similar?UserId=${session.userId}&Limit=12&Fields=Overview,PrimaryImageAspectRatio"
            val body = executeGet(session.serverUrl, path, session.accessToken)
            json.decodeFromString<MediaItemsResponse>(body).items
        }

    suspend fun setFavorite(session: JellyfinSession, itemId: String, favorite: Boolean) =
        withContext(Dispatchers.IO) {
            val path = "/Users/${session.userId}/FavoriteItems/$itemId"
            if (favorite) executePost(session.serverUrl, path, session.accessToken)
            else executeDelete(session.serverUrl, path, session.accessToken)
        }

    suspend fun setPlayed(session: JellyfinSession, itemId: String, played: Boolean) =
        withContext(Dispatchers.IO) {
            val path = "/Users/${session.userId}/PlayedItems/$itemId"
            if (played) executePost(session.serverUrl, path, session.accessToken)
            else executeDelete(session.serverUrl, path, session.accessToken)
        }

    /**
     * Запрашивает /Items/{id}/PlaybackInfo по схеме PlaybackManager официального клиента
     * и возвращает оптимальный поток (DirectPlay или HLS-транскодирование).
     */
    suspend fun resolveVideoPlayback(
        session: JellyfinSession,
        itemId: String,
        qualitySetting: String = "direct",
        startTimeTicks: Long = 0L,
        audioStreamIndex: Int? = null,
        subtitleStreamIndex: Int? = null,
    ): ResolvedVideoPlayback = withContext(Dispatchers.IO) {
        val maxBitrate = when (qualitySetting) {
            "4k" -> 80_000_000
            "1080p" -> 20_000_000
            "720p" -> 8_000_000
            "480p" -> 3_000_000
            else -> 120_000_000
        }
        val preferDirect = qualitySetting == "direct" || qualitySetting == "4k"

        val playbackReqJson = buildJsonObject {
            put("UserId", session.userId)
            put("StartTimeTicks", startTimeTicks)
            put("MaxStreamingBitrate", maxBitrate)
            put("EnableDirectPlay", preferDirect)
            put("EnableDirectStream", true)
            put("EnableTranscoding", true)
            put("AllowVideoStreamCopy", true)
            put("AllowAudioStreamCopy", true)
            put("AutoOpenLiveStream", true)
            if (audioStreamIndex != null && audioStreamIndex >= 0) put("AudioStreamIndex", audioStreamIndex)
            if (subtitleStreamIndex != null) put("SubtitleStreamIndex", subtitleStreamIndex)
            putJsonObject("DeviceProfile") {
                put("MaxStreamingBitrate", maxBitrate)
                put("DirectPlayProfiles", buildJsonArray {
                    add(buildJsonObject {
                        put("Container", "mp4,m4v,mkv,webm,mov,ts")
                        put("Type", "Video")
                        put("VideoCodec", "h264,hevc,h265,vp9,av1,mpeg4")
                        put("AudioCodec", "aac,mp3,ac3,eac3,opus,flac,vorbis")
                    })
                })
                put("TranscodingProfiles", buildJsonArray {
                    add(buildJsonObject {
                        put("Container", "ts")
                        put("Type", "Video")
                        put("VideoCodec", "h264")
                        put("AudioCodec", "aac,mp3")
                        put("Protocol", "hls")
                        put("Context", "Streaming")
                    })
                })
            }
        }.toString()

        val info = runCatching {
            val resp = executePost(session.serverUrl, "/Items/$itemId/PlaybackInfo?UserId=${session.userId}", session.accessToken, playbackReqJson)
            json.decodeFromString<PlaybackInfoResponse>(resp)
        }.getOrNull()

        val source = info?.mediaSources?.firstOrNull()
        val playSessionId = info?.playSessionId.orEmpty()
        val sourceId = source?.id?.ifBlank { itemId } ?: itemId

        val streamUrl = when {
            source != null && preferDirect && source.supportsDirectPlay -> {
                if (!source.path.isNullOrBlank() && (source.path.startsWith("http://") || source.path.startsWith("https://"))) {
                    source.path
                } else {
                    val containerParam = source.container?.takeIf { it.isNotBlank() }?.let { "&Container=$it" }.orEmpty()
                    val tagParam = source.eTag?.takeIf { it.isNotBlank() }?.let { "&Tag=$it" }.orEmpty()
                    "${session.serverUrl}/Videos/$itemId/stream?Static=true&MediaSourceId=$sourceId$containerParam$tagParam&ApiKey=${session.accessToken}"
                }
            }
            source != null && !source.transcodingUrl.isNullOrBlank() -> {
                val rawTranscode = source.transcodingUrl
                if (rawTranscode.startsWith("http://") || rawTranscode.startsWith("https://")) {
                    rawTranscode
                } else {
                    val sep = if (rawTranscode.contains("?")) "&" else "?"
                    "${session.serverUrl}${if (rawTranscode.startsWith("/")) "" else "/"}$rawTranscode${sep}ApiKey=${session.accessToken}"
                }
            }
            else -> {
                if (preferDirect) {
                    "${session.serverUrl}/Videos/$itemId/stream?Static=true&MediaSourceId=$sourceId&ApiKey=${session.accessToken}"
                } else {
                    "${session.serverUrl}/Videos/$itemId/master.m3u8?MediaSourceId=$sourceId&VideoCodec=h264&AudioCodec=aac&MaxStreamingBitrate=$maxBitrate&PlaySessionId=$playSessionId&ApiKey=${session.accessToken}"
                }
            }
        }

        val audioTracks = source?.mediaStreams?.filter { it.type.equals("Audio", ignoreCase = true) }.orEmpty()
        val subTracks = source?.mediaStreams?.filter { it.type.equals("Subtitle", ignoreCase = true) }.orEmpty()

        ResolvedVideoPlayback(
            streamUrl = streamUrl,
            mediaSourceId = sourceId,
            playSessionId = playSessionId,
            isDirectPlay = source?.supportsDirectPlay == true && preferDirect,
            audioStreams = audioTracks,
            subtitleStreams = subTracks,
        )
    }

    suspend fun reportPlaybackProgress(
        session: JellyfinSession,
        itemId: String,
        mediaSourceId: String,
        playSessionId: String,
        positionMs: Long,
        isPaused: Boolean,
        event: String = "progress", // start, progress, stop
    ) = withContext(Dispatchers.IO) {
        val endpoint = when (event) {
            "start" -> "/Sessions/Playing"
            "stop" -> "/Sessions/Playing/Stopped"
            else -> "/Sessions/Playing/Progress"
        }
        val payload = buildJsonObject {
            put("ItemId", itemId)
            put("MediaSourceId", mediaSourceId)
            if (playSessionId.isNotBlank()) put("PlaySessionId", playSessionId)
            put("PositionTicks", (positionMs.coerceAtLeast(0L) * 10_000L))
            put("IsPaused", isPaused)
            put("PlayMethod", "DirectPlay")
        }.toString()

        runCatching {
            executePost(session.serverUrl, endpoint, session.accessToken, payload)
        }
    }

    suspend fun fetchAllTracks(session: JellyfinSession): List<JellyfinTrack> =
        withContext(Dispatchers.IO) {
            val url = "/Users/${session.userId}/Items" +
                "?Recursive=true&IncludeItemTypes=Audio&SortBy=Album,ParentIndexNumber,IndexNumber&Limit=400"
            val body = executeGet(session.serverUrl, url, session.accessToken)
            json.decodeFromString<ItemsResponse>(body).items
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
            "&ApiKey=${session.accessToken}"
    }

    fun buildCoverUrl(session: JellyfinSession, itemId: String): String {
        return "${session.serverUrl}/Items/$itemId/Images/Primary?maxWidth=600&quality=90&ApiKey=${session.accessToken}"
    }

    fun buildPrimaryImageUrl(session: JellyfinSession, item: JellyfinMediaItem, maxWidth: Int = 520): String {
        val targetId = when {
            item.imageTags.containsKey("Primary") -> item.id
            !item.seriesId.isNullOrBlank() -> item.seriesId
            !item.albumId.isNullOrBlank() -> item.albumId
            else -> item.id
        }
        val tag = item.imageTags["Primary"] ?: item.seriesPrimaryImageTag
        val tagParam = if (!tag.isNullOrBlank()) "&tag=$tag" else ""
        return "${session.serverUrl}/Items/$targetId/Images/Primary?maxWidth=$maxWidth&quality=90$tagParam&ApiKey=${session.accessToken}"
    }

    fun buildBackdropImageUrl(session: JellyfinSession, item: JellyfinMediaItem, maxWidth: Int = 1280): String {
        val targetId = when {
            item.backdropImageTags.isNotEmpty() -> item.id
            !item.parentBackdropItemId.isNullOrBlank() -> item.parentBackdropItemId
            !item.seriesId.isNullOrBlank() -> item.seriesId
            else -> item.id
        }
        val hasBackdrop = item.backdropImageTags.isNotEmpty() || !item.parentBackdropItemId.isNullOrBlank()
        val imageType = if (hasBackdrop) "Backdrop/0" else "Primary"
        return "${session.serverUrl}/Items/$targetId/Images/$imageType?maxWidth=$maxWidth&quality=85&ApiKey=${session.accessToken}"
    }
}
